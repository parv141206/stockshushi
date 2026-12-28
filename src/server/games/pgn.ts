import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import type { games } from "@/server/db/schema";
import type { Color } from "@/lib/chess/types";

export type NewGame = typeof games.$inferInsert;

/** Splits a PGN file into single games. A tag line that follows moves (outside a comment) starts the next one. */
export function splitPgn(text: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let inMoves = false;
  let inComment = false;
  const flush = () => { const s = cur.join("\n").trim(); if (s) out.push(s); cur = []; inMoves = false; };
  for (const line of text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n")) {
    const isTag = !inComment && /^\s*\[\w+\s+"/.test(line);
    if (isTag && inMoves) flush();
    cur.push(line);
    if (isTag || !line.trim()) continue;
    inMoves = true;
    for (const ch of line) {
      if (inComment) { if (ch === "}") inComment = false; }
      else if (ch === "{") inComment = true;
      else if (ch === ";") break;
    }
  }
  flush();
  return out;
}

const same = (a: string | null | undefined, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Which side one of `names` played, or null when it cannot be told. */
export function detectColor(white: string, black: string, names: string[]): Color | null {
  const mine = names.filter((n) => n.trim());
  const w = mine.some((n) => same(white, n)), b = mine.some((n) => same(black, n));
  return w === b ? null : w ? "white" : "black";
}

/** From a PGN TimeControl such as "600+5", "180" or "1/86400". */
export function speedOf(tc: string | undefined): string | null {
  if (!tc) return null;
  if (tc.includes("/")) return "daily";
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc);
  if (!m) return null;
  const secs = Number(m[1]) + 40 * Number(m[2] ?? 0);
  return secs < 180 ? "bullet" : secs < 600 ? "blitz" : secs < 3600 ? "rapid" : "classical";
}

/** ".../openings/Caro-Kann-Defense-Exchange-Variation-3...cxd5-4.Bd3" -> "Caro-Kann Defense Exchange Variation" */
export function openingFromEcoUrl(url: string | undefined): string | null {
  const slug = url?.split("/openings/")[1];
  if (!slug) return null;
  const words = decodeURIComponent(slug).split("-");
  const end = words.findIndex((w) => /^\d+\./.test(w));
  const name = (end === -1 ? words : words.slice(0, end)).join(" ")
    .replace(/Caro Kann/, "Caro-Kann").replace(/Nimzo (Indian|Larsen)/, "Nimzo-$1").replace(/Queens /, "Queen's ").replace(/Kings /, "King's ");
  return name.trim() || null;
}

/** The same game gets the same id whether it was synced or pasted. */
export function idFromUrl(url: string | null | undefined): { id: string; source: "chesscom" | "lichess" } | null {
  const cc = /chess\.com\/(?:game\/)?(live|daily)(?:\/game)?\/(\d+)(?![\w-])/.exec(url ?? "");
  if (cc) return { id: `cc-${cc[1]}-${cc[2]}`, source: "chesscom" };
  const li = /lichess\.org\/(?:game\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?![A-Za-z0-9])/.exec(url ?? "");
  return li ? { id: `li-${li[1]}`, source: "lichess" } : null;
}

export interface ParsedGame { pgn: string; headers: Record<string, string>; sans: string[] }

/** Throws a friendly message when the text is not a playable standard game. */
export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  try { chess.loadPgn(pgn); } catch { throw new Error("I could not read the moves in this game."); }
  const headers = Object.fromEntries(Object.entries(chess.getHeaders()).filter((e): e is [string, string] => typeof e[1] === "string"));
  if (headers.Variant && !/^(standard|from position)$/i.test(headers.Variant)) throw new Error("Only standard chess works here, not variants.");
  const sans = chess.history();
  if (sans.length < 2) throw new Error("This game has no moves to look at.");
  return { pgn, headers, sans };
}

const clean = (s: string | undefined) => (s && s !== "?" && s !== "-" ? s : null);
const num = (s: string | undefined) => { const n = Number(s); return Number.isInteger(n) && n > 0 ? n : null; };

function playedAt(h: Record<string, string>): number | null {
  const [y, m, d] = (clean(h.UTCDate) ?? clean(h.Date) ?? "").split(".").map(Number);
  if (!y) return null;
  const [hh, mm, ss] = (clean(h.UTCTime) ?? "12:00:00").split(":").map(Number);
  const t = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0);
  return Number.isFinite(t) ? t : null;
}

export function gameFromPgn(g: ParsedGame, myColor: Color, now = Date.now()): NewGame {
  const h = g.headers;
  const url = [h.Link, h.Site].find((u) => idFromUrl(u)) ?? null;
  const known = idFromUrl(url);
  const white = clean(h.White) ?? "White", black = clean(h.Black) ?? "Black";
  const hash = createHash("sha1").update([white, black, clean(h.UTCDate) ?? clean(h.Date) ?? "", clean(h.Round) ?? "", g.sans.join(" ")].join("|")).digest("hex").slice(0, 16);
  return {
    id: known?.id ?? `pgn-${hash}`, source: known?.source ?? "pgn", url, pgn: g.pgn, white, black, myColor,
    whiteElo: num(h.WhiteElo), blackElo: num(h.BlackElo), result: /^(1-0|0-1|1\/2-1\/2)$/.test(h.Result ?? "") ? h.Result! : "*",
    speed: speedOf(h.TimeControl), eco: clean(h.ECO), opening: clean(h.Opening) ?? openingFromEcoUrl(h.ECOUrl), playedAt: playedAt(h) ?? now,
  };
}

export interface ChesscomGame {
  url: string; pgn?: string; rules: string; time_class?: string; end_time: number;
  white: { username: string; rating?: number; result: string };
  black: { username: string; rating?: number; result: string };
}

/** Null for variants and games without moves. */
export function fromChesscom(g: ChesscomGame, user: string): NewGame | null {
  if (g.rules !== "chess" || !g.pgn) return null;
  const known = idFromUrl(g.url);
  const myColor = detectColor(g.white.username, g.black.username, [user]);
  if (!known || !myColor) return null;
  try {
    return {
      ...gameFromPgn(parseGame(g.pgn), myColor), ...known, url: g.url, white: g.white.username, black: g.black.username,
      whiteElo: g.white.rating ?? null, blackElo: g.black.rating ?? null,
      result: g.white.result === "win" ? "1-0" : g.black.result === "win" ? "0-1" : "1/2-1/2",
      speed: g.time_class ?? null, playedAt: g.end_time * 1000,
    };
  } catch { return null; }
}

interface LichessPlayer { user?: { name: string }; rating?: number; aiLevel?: number }
export interface LichessGame {
  id: string; variant: string; speed: string; createdAt: number; lastMoveAt?: number; winner?: Color; status: string;
  players: { white: LichessPlayer; black: LichessPlayer }; opening?: { eco: string; name: string }; pgn?: string;
}
const liName = (p: LichessPlayer) => p.user?.name ?? (p.aiLevel ? `Stockfish level ${p.aiLevel}` : "Anonymous");

export function fromLichess(g: LichessGame, user: string): NewGame | null {
  if (g.variant !== "standard" || !g.pgn) return null;
  const white = liName(g.players.white), black = liName(g.players.black);
  const myColor = detectColor(white, black, [user]);
  if (!myColor) return null;
  try {
    return {
      ...gameFromPgn(parseGame(g.pgn), myColor), id: `li-${g.id}`, source: "lichess", url: `https://lichess.org/${g.id}`, white, black,
      whiteElo: g.players.white.rating ?? null, blackElo: g.players.black.rating ?? null,
      result: g.winner ? (g.winner === "white" ? "1-0" : "0-1") : "1/2-1/2",
      speed: g.speed === "ultraBullet" ? "bullet" : g.speed === "correspondence" ? "daily" : g.speed,
      eco: g.opening?.eco ?? null, opening: g.opening?.name ?? null, playedAt: g.lastMoveAt ?? g.createdAt,
    };
  } catch { return null; }
}
