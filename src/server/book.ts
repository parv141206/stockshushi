import { Chess } from "chess.js";
import { eq, inArray } from "drizzle-orm";
import { epd } from "@/lib/chess/score";
import { lichessBand } from "@/lib/settings";
import { ref } from "@/server/db";
import { bookMoves as bookTable, openingNames } from "@/server/db/ref-schema";
import { getSettings } from "@/server/settings";

export const BANDS = [1000, 1200, 1400, 1600, 1800, 2000];
/** Below this many games one band says little, so neighbouring bands are added. */
const ENOUGH = 20;

export interface BookMove { uci: string; san: string; white: number; draws: number; black: number; total: number; share: number }
export interface Book { total: number; moves: BookMove[] }

/** chess.js only writes an en passant square when the capture is legal, so every FEN gets the same key as the book. */
function key(fen: string) {
  try {
    return epd(new Chess(fen).fen());
  } catch {
    return null;
  }
}

/** The app has to work before `pnpm run setup` has filled reference.db. */
export async function orEmpty<T>(query: PromiseLike<T[]>): Promise<T[]> {
  try {
    return await query;
  } catch (e) {
    if (`${e} ${(e as Error).cause}`.includes("no such table")) return [];
    throw e;
  }
}

/** What real players of this strength play here, most popular first. Empty when the position is out of book. */
export async function bookMoves(fen: string, band?: number): Promise<Book> {
  const k = key(fen);
  if (!k) return { total: 0, moves: [] };
  const want = band ?? lichessBand((await getSettings()).elo);
  const rows = await orEmpty(ref.select().from(bookTable).where(eq(bookTable.epd, k)));
  const sums = new Map<string, BookMove>();
  let total = 0;
  for (const b of [...BANDS].sort((x, y) => Math.abs(x - want) - Math.abs(y - want))) {
    if (total >= ENOUGH) break;
    for (const r of rows) {
      if (r.band !== b) continue;
      const m = sums.get(r.uci) ?? { uci: r.uci, san: r.san, white: 0, draws: 0, black: 0, total: 0, share: 0 };
      m.white += r.white;
      m.draws += r.draws;
      m.black += r.black;
      m.total = m.white + m.draws + m.black;
      sums.set(r.uci, m);
      total += r.white + r.draws + r.black;
    }
  }
  const moves = [...sums.values()].map((m) => ({ ...m, share: m.total / total })).sort((a, b) => b.total - a.total);
  return { total, moves };
}

/** Name of exactly this position, if it has one. */
export async function openingName(fen: string): Promise<{ eco: string; name: string } | null> {
  const k = key(fen);
  if (!k) return null;
  const [row] = await orEmpty(ref.select({ eco: openingNames.eco, name: openingNames.name }).from(openingNames).where(eq(openingNames.epd, k)));
  return row ?? null;
}

/** Every named position along a line of UCI moves from the start position, in order. */
export async function lineNames(moves: string[]): Promise<{ ply: number; eco: string; name: string }[]> {
  const c = new Chess();
  const keys: string[] = [];
  try {
    for (const m of moves.slice(0, 40)) {
      c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      keys.push(epd(c.fen()));
    }
  } catch { /* stop at the first illegal move */ }
  if (!keys.length) return [];
  const rows = new Map((await orEmpty(ref.select().from(openingNames).where(inArray(openingNames.epd, keys)))).map((r) => [r.epd, r]));
  return keys.flatMap((k, i) => { const r = rows.get(k); return r ? [{ ply: i + 1, eco: r.eco, name: r.name }] : []; });
}

/** Most specific name reached along a line of UCI moves from the start position. */
export async function lineName(moves: string[]): Promise<{ eco: string; name: string } | null> {
  const last = (await lineNames(moves)).at(-1);
  return last ? { eco: last.eco, name: last.name } : null;
}
