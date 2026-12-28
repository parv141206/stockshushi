import { Chess } from "chess.js";
import { type Board, readBoard, sq, sqName } from "@/lib/chess/tactics";
import type { Color } from "@/lib/chess/types";

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

/**
 * Every square a piece could reach on some board, as on chess.com: whatever stands in the way may be gone by then,
 * and a square with an own piece may be a recapture. Only the kings are off limits.
 */
export function premoveDests(fen: string, color: Color): Map<string, string[]> {
  const board = readBoard(fen), me = color[0], rights = fen.split(" ")[2]!;
  const out = new Map<string, string[]>();
  board.forEach((p, s) => {
    if (!p || p.color !== me) return;
    const f = s % 8, r = Math.floor(s / 8), up = me === "w" ? 1 : -1, home = me === "w" ? 0 : 7;
    const to: number[] = [];
    const add = (df: number, dr: number) => { const x = f + df, y = r + dr; if (x < 0 || x > 7 || y < 0 || y > 7) return false; to.push(y * 8 + x); return true; };
    if (p.type === "n") KNIGHT.forEach(([a, b]) => add(a!, b!));
    else if (p.type === "k") {
      [...STRAIGHT, ...DIAGONAL].forEach(([a, b]) => add(a!, b!));
      if (s === home * 8 + 4) { if (rights.includes(me === "w" ? "K" : "k")) add(2, 0); if (rights.includes(me === "w" ? "Q" : "q")) add(-2, 0); }
    } else if (p.type === "p") { add(0, up); if (r === home + up) add(0, 2 * up); add(-1, up); add(1, up); }
    else for (const [a, b] of [...(p.type !== "b" ? STRAIGHT : []), ...(p.type !== "r" ? DIAGONAL : [])]) for (let i = 1; add(a! * i, b! * i); i++);
    const ok = to.filter((t) => board[t]?.type !== "k").map(sqName);
    if (ok.length) out.set(sqName(s), ok);
  });
  return out;
}

/** The board as it will look when the queued moves have been played. */
export function withPremoves(fen: string, queue: string[]): string {
  if (!queue.length) return fen;
  const board: Board = readBoard(fen);
  const parts = fen.split(" ");
  let rights = parts[2]!;
  for (const uci of queue) {
    const from = sq(uci.slice(0, 2)), to = sq(uci.slice(2, 4)), p = board[from];
    if (!p) continue;
    const last = Math.floor(to / 8);
    board[to] = p.type === "p" && (last === 0 || last === 7) ? { type: "q", color: p.color } : p;
    board[from] = null;
    if (p.type === "k") {
      if (Math.abs(to - from) === 2) { const row = last * 8, short = to > from; board[row + (short ? 5 : 3)] = board[row + (short ? 7 : 0)]!; board[row + (short ? 7 : 0)] = null; }
      rights = rights.replace(p.color === "w" ? /[KQ]/g : /[kq]/g, "");
    }
  }
  const rows = Array.from({ length: 8 }, (_, i) => board.slice((7 - i) * 8, (7 - i) * 8 + 8).map((p) => (p ? (p.color === "w" ? p.type.toUpperCase() : p.type) : "1")).join("").replace(/1+/g, (x) => String(x.length)));
  return [rows.join("/"), parts[1], rights || "-", "-", ...parts.slice(4)].join(" ");
}

/** The queued move as a legal one in this position, or null. Pawns become queens, as on chess.com. */
export function legalPremove(fen: string, uci: string): string | null {
  const m = new Chess(fen).moves({ verbose: true }).find((x) => x.from + x.to === uci.slice(0, 4) && (!x.promotion || x.promotion === "q"));
  return m ? m.lan : null;
}
