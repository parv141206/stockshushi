import { TRPCError } from "@trpc/server";
import { asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { gradeSrs } from "@/lib/srs";
import { logActivity } from "@/server/activity";
import { games, mistakes } from "@/server/db/schema";
import { publicProcedure, router } from "../trpc";

const row = {
  id: mistakes.id, gameId: mistakes.gameId, ply: mistakes.ply, fen: mistakes.fen, playedUci: mistakes.playedUci, bestUci: mistakes.bestUci,
  accept: mistakes.accept, kind: mistakes.kind, phase: mistakes.phase, winLoss: mistakes.winLoss, explanation: mistakes.explanation,
  due: mistakes.due, reps: mistakes.reps, lapses: mistakes.lapses,
  white: games.white, black: games.black, myColor: games.myColor, playedAt: games.playedAt,
  /** The opponent's move that led here, so the drill can animate it. */
  prevUci: sql<string | null>`json_extract(${games.review}, '$.moves[' || (${mistakes.ply} - 2) || '].uci')`,
  prevFen: sql<string | null>`json_extract(${games.review}, '$.moves[' || (${mistakes.ply} - 2) || '].fenBefore')`,
};

export const mistakesRouter = router({
  list: publicProcedure.query(({ ctx }) =>
    ctx.db.select(row).from(mistakes).innerJoin(games, eq(games.id, mistakes.gameId)).orderBy(desc(games.playedAt), asc(mistakes.ply)),
  ),

  /** What to drill now. With `ids`, exactly those, due or not. */
  queue: publicProcedure.input(z.object({ ids: z.array(z.number().int()).optional() })).query(({ ctx, input }) =>
    ctx.db.select(row).from(mistakes).innerJoin(games, eq(games.id, mistakes.gameId))
      .where(input.ids ? inArray(mistakes.id, input.ids) : lte(mistakes.due, Date.now()))
      .orderBy(asc(mistakes.due)).limit(input.ids ? 500 : 30),
  ),

  grade: publicProcedure.input(z.object({ id: z.number().int(), outcome: z.enum(["again", "hard", "good", "easy"]) })).mutation(async ({ ctx, input }) => {
    const [m] = await ctx.db.select().from(mistakes).where(eq(mistakes.id, input.id));
    if (!m) throw new TRPCError({ code: "NOT_FOUND", message: "This mistake is gone. Its game may have been removed." });
    const next = gradeSrs(m, input.outcome);
    await ctx.db.update(mistakes).set(next).where(eq(mistakes.id, m.id));
    const fixed = input.outcome !== "again";
    await logActivity({ kind: "mistake", xp: fixed ? 4 : 1, correct: input.outcome === "good" || input.outcome === "easy", ref: String(m.id) });
    return { due: next.due };
  }),
});
