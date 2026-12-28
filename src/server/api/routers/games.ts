import { TRPCError } from "@trpc/server";
import { Chess } from "chess.js";
import { and, desc, eq, inArray, min, notInArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { GameReview } from "@/lib/chess/types";
import { newSrs } from "@/lib/srs";
import { logActivity } from "@/server/activity";
import { lineName } from "@/server/book";
import { db } from "@/server/db";
import { games, mistakes } from "@/server/db/schema";
import { BOT } from "@/components/play/game";
import { exportGame } from "@/server/games/export";
import { detectColor, gameFromPgn, parseGame, splitPgn, type NewGame, type ParsedGame } from "@/server/games/pgn";
import { openingCheck } from "@/server/games/opening-check";
import { fetchChesscom, fetchLichess, monthOf } from "@/server/games/sources";
import { loadCourses } from "@/server/openings/courses";
import { getSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

const color = z.enum(["white", "black"]);

/** Fills in the opening from our own book when the source did not name it. */
async function named(row: NewGame): Promise<NewGame> {
  if (row.opening) return row;
  const chess = new Chess();
  chess.loadPgn(row.pgn);
  if (chess.getHeaders().FEN) return row;
  const o = await lineName(chess.history({ verbose: true }).map((m) => m.lan));
  return o ? { ...row, opening: o.name, eco: row.eco ?? o.eco } : row;
}

/** Skips games that are already here. Returns how many were new. */
async function insertNew(rows: NewGame[]): Promise<number> {
  let added = 0;
  for (let i = 0; i < rows.length; i += 50) {
    added += (await db.insert(games).values(await Promise.all(rows.slice(i, i + 50).map(named))).onConflictDoNothing().returning({ id: games.id })).length;
  }
  return added;
}

/** chess.com PGNs carry a different id than its API, so a pasted game is also matched on players and moves. */
async function alreadyHere(g: NewGame): Promise<boolean> {
  const rows = await db.select({ pgn: games.pgn }).from(games).where(and(eq(sql`lower(${games.white})`, g.white.toLowerCase()), eq(sql`lower(${games.black})`, g.black.toLowerCase())));
  const moves = parseGame(g.pgn).sans.join(" ");
  return rows.some((r) => parseGame(r.pgn).sans.join(" ") === moves);
}

const reviewSchema = z.custom<GameReview>((v) => {
  const r = v as GameReview | null;
  return !!r && typeof r.accuracy?.white === "number" && typeof r.accuracy.black === "number" && Array.isArray(r.moves) && r.moves.length > 0;
}, "That does not look like a finished review.");

export const gamesRouter = router({
  /** Light rows only: no PGN and no review body. */
  list: publicProcedure.query(({ ctx }) =>
    ctx.db.select({
      id: games.id, source: games.source, white: games.white, black: games.black, whiteElo: games.whiteElo, blackElo: games.blackElo,
      myColor: games.myColor, result: games.result, speed: games.speed, opening: games.opening, playedAt: games.playedAt, reviewedAt: games.reviewedAt,
      accuracy: sql<number | null>`json_extract(${games.review}, '$.accuracy.' || ${games.myColor})`,
    }).from(games).orderBy(desc(games.playedAt)),
  ),

  get: publicProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const [g] = await ctx.db.select().from(games).where(eq(games.id, input.id));
    if (!g) throw new TRPCError({ code: "NOT_FOUND", message: "This game is not here. It may have been removed." });
    return g;
  }),

  /** Where the game left my active courses for the side I had. Null when it never entered one. */
  openingCheck: publicProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const [g] = await ctx.db.select({ pgn: games.pgn, myColor: games.myColor }).from(games).where(eq(games.id, input.id));
    if (!g) return null;
    const chess = new Chess();
    chess.loadPgn(g.pgn);
    const moves = chess.history({ verbose: true }).slice(0, 60).map((m, i) => ({
      ply: i + 1, san: m.san, uci: m.lan, fenBefore: m.before, fenAfter: m.after, color: m.color === "w" ? ("white" as const) : ("black" as const),
    }));
    const mine = (await loadCourses((await getSettings()).activeCourses)).filter((l) => l.course.side === g.myColor);
    return openingCheck(moves, mine, g.myColor);
  }),

  /** Fetch recent games. `older` continues before what we already have, or before `cursor` if given. */
  sync: publicProcedure
    .input(z.object({ source: z.enum(["chesscom", "lichess"]), months: z.number().int().min(1).max(12).default(3), older: z.boolean().default(false), cursor: z.string().optional(), user: z.string().max(60).optional() }))
    .mutation(async ({ ctx, input }) => {
      const s = await getSettings();
      const user = (input.user || (input.source === "chesscom" ? s.chesscomUser : s.lichessUser)).trim();
      if (!user) throw new TRPCError({ code: "BAD_REQUEST", message: "Tell me your username first." });
      let before = input.cursor;
      if (input.older && !before) {
        const [row] = await ctx.db.select({ t: min(games.playedAt) }).from(games).where(eq(games.source, input.source));
        if (row?.t) before = input.source === "chesscom" ? monthOf(row.t) : String(row.t);
      }
      const r = input.source === "chesscom" ? await fetchChesscom(user, input.months, before) : await fetchLichess(user, before);
      return { added: await insertNew(r.games), found: r.games.length, cursor: r.cursor };
    }),

  /** One or many games. Games whose side cannot be told come back in `ask`; send again with `me` or `myColor`. */
  importPgn: publicProcedure
    .input(z.object({ pgn: z.string().min(1).max(8_000_000), me: z.string().optional(), myColor: color.optional() }))
    .mutation(async ({ input }) => {
      const s = await getSettings();
      const names = [s.chesscomUser, s.lichessUser, s.name, input.me ?? ""];
      const ready: NewGame[] = [];
      const ask: { white: string; black: string }[] = [];
      let bad = 0, known = 0, firstError: string | null = null;
      for (const text of splitPgn(input.pgn)) {
        let g: ParsedGame;
        try { g = parseGame(text); } catch (e) { bad++; firstError ??= (e as Error).message; continue; }
        const white = g.headers.White ?? "?", black = g.headers.Black ?? "?";
        const side = detectColor(white, black, names) ?? (g.headers.Site === "StockShushi" && (white === BOT) !== (black === BOT) ? (white === BOT ? "black" : "white") : input.myColor);
        if (!side) { ask.push({ white, black }); continue; }
        const row = gameFromPgn(g, side);
        if (await alreadyHere(row)) known++; else ready.push(row);
      }
      const added = await insertNew(ready);
      return { added, known: known + ready.length - added, bad, firstError, ask, id: added === 1 ? ready[0]!.id : null };
    }),

  /** Games as one PGN text in chess.com's format, newest first. A mutation only because a long id list does not fit in a URL. */
  exportPgn: publicProcedure.input(z.object({ ids: z.array(z.string()).min(1) })).mutation(async ({ ctx, input }) => {
    const want = new Set(input.ids);
    const rows = (await ctx.db.select().from(games).orderBy(desc(games.playedAt))).filter((g) => want.has(g.id));
    return { pgn: rows.map(exportGame).join("\n\n"), count: rows.length };
  }),

  /** A game played inside the app. Also logs the "game played" activity. */
  save: publicProcedure
    .input(z.object({ pgn: z.string().min(1).max(200_000), myColor: color, speed: z.string().max(20).default("casual"), source: z.literal("stockshushi").default("stockshushi") }))
    .mutation(async ({ ctx, input }) => {
      let g: ParsedGame;
      try { g = parseGame(input.pgn); } catch (e) { throw new TRPCError({ code: "BAD_REQUEST", message: (e as Error).message }); }
      const id = `ss-${randomUUID().slice(0, 13)}`;
      await ctx.db.insert(games).values({ ...(await named(gameFromPgn(g, input.myColor))), id, source: input.source, url: null, speed: input.speed, playedAt: Date.now() });
      await logActivity({ kind: "game", xp: 15, ref: id });
      return { id };
    }),

  /** Stores the review and turns my own bad moves into drills. Safe to call again: drill progress is kept. */
  saveReview: publicProcedure.input(z.object({ id: z.string(), review: reviewSchema })).mutation(async ({ ctx, input }) => {
    const [g] = await ctx.db.select({ myColor: games.myColor, reviewedAt: games.reviewedAt }).from(games).where(eq(games.id, input.id));
    if (!g) throw new TRPCError({ code: "NOT_FOUND", message: "This game is not here. It may have been removed." });
    const mine = input.review.moves.filter((m) => m.color === g.myColor && m.bestUci && m.bestUci !== m.uci && (m.cls === "mistake" || m.cls === "blunder" || m.cls === "miss"));
    await ctx.db.transaction(async (tx) => {
      await tx.update(games).set({ review: input.review, reviewedAt: Date.now() }).where(eq(games.id, input.id));
      await tx.delete(mistakes).where(and(eq(mistakes.gameId, input.id), notInArray(mistakes.ply, mine.map((m) => m.ply))));
      for (const m of mine) {
        const facts = { fen: m.fenBefore, playedUci: m.uci, bestUci: m.bestUci!, accept: m.accept, kind: m.cls, phase: m.phase, winLoss: m.winLoss, explanation: m.explanation };
        await tx.insert(mistakes).values({ gameId: input.id, ply: m.ply, ...facts, ...newSrs() }).onConflictDoUpdate({ target: [mistakes.gameId, mistakes.ply], set: facts });
      }
    });
    if (!g.reviewedAt) await logActivity({ kind: "review", xp: 10, ref: input.id });
    return { mistakes: mine.length };
  }),

  remove: publicProcedure.input(z.object({ ids: z.array(z.string()).min(1) })).mutation(async ({ ctx, input }) => {
    await ctx.db.delete(mistakes).where(inArray(mistakes.gameId, input.ids));
    await ctx.db.delete(games).where(inArray(games.id, input.ids));
  }),
});
