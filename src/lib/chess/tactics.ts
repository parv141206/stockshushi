/** Checked facts about a position. Nothing here guesses: every function reads the board and counts. */
import { Chess, type Color as Side, type PieceSymbol } from "chess.js";

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NAME: Record<PieceSymbol, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

export interface Piece {
  type: PieceSymbol;
  color: Side;
}
/** 64 squares, a1 = 0, b1 = 1 ... h8 = 63. */
export type Board = (Piece | null)[];
export interface Target extends Piece {
  square: string;
}

const other = (c: Side): Side => (c === "w" ? "b" : "w");
export const sq = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;
export const sqName = (i: number) => String.fromCharCode(97 + (i % 8)) + (Math.floor(i / 8) + 1);

export function readBoard(fen: string): Board {
  const out: Board = Array(64).fill(null);
  fen.split(" ")[0]!.split("/").forEach((row, i) => {
    let file = 0;
    for (const c of row) {
      if (c >= "1" && c <= "8") file += Number(c);
      else out[(7 - i) * 8 + file++] = { type: c.toLowerCase() as PieceSymbol, color: c === c.toLowerCase() ? "b" : "w" };
    }
  });
  return out;
}

const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const KING_STEPS = [...ROOK_DIRS, ...BISHOP_DIRS];
const KNIGHT_STEPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;

function step(from: number, df: number, dr: number): number | null {
  const f = (from % 8) + df;
  const r = Math.floor(from / 8) + dr;
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : r * 8 + f;
}
/** Occupied squares along a ray, nearest first. */
function ray(board: Board, from: number, df: number, dr: number): number[] {
  const out: number[] = [];
  for (let s = step(from, df, dr); s !== null; s = step(s, df, dr)) if (board[s]) out.push(s);
  return out;
}
const slideDirs = (t: PieceSymbol) => (t === "r" ? ROOK_DIRS : t === "b" ? BISHOP_DIRS : t === "q" ? KING_STEPS : []);

/** Occupied squares the piece on `from` hits, of either colour. */
function hits(board: Board, from: number): number[] {
  const p = board[from];
  if (!p) return [];
  if (p.type === "q" || p.type === "r" || p.type === "b") {
    return slideDirs(p.type).flatMap(([f, r]) => ray(board, from, f, r).slice(0, 1));
  }
  const up = p.color === "w" ? 1 : -1;
  const steps = p.type === "n" ? KNIGHT_STEPS : p.type === "k" ? KING_STEPS : ([[1, up], [-1, up]] as const);
  return steps.map(([f, r]) => step(from, f, r)).filter((s): s is number => s !== null && board[s] !== null);
}

/** Squares of `color` pieces that attack an occupied square, cheapest piece first. */
export function attackers(board: Board, target: number, color: Side): number[] {
  const out: number[] = [];
  for (let s = 0; s < 64; s++) if (board[s]?.color === color && hits(board, s).includes(target)) out.push(s);
  return out.sort((a, b) => VALUE[board[a]!.type] - VALUE[board[b]!.type]);
}

function inCheck(board: Board, color: Side): boolean {
  const king = board.findIndex((p) => p?.type === "k" && p.color === color);
  return king >= 0 && attackers(board, king, other(color)).length > 0;
}

function moved(board: Board, from: number, to: number): Board {
  const next = board.slice();
  const p = board[from]!;
  const last = Math.floor(to / 8);
  next[to] = p.type === "p" && (last === 0 || last === 7) ? { type: "q", color: p.color } : p;
  next[from] = null;
  return next;
}

/** What `side` wins by capturing with one given piece, if both sides then recapture sensibly. Can be negative. Null if illegal. */
export function captureGain(board: Board, from: number, to: number): number | null {
  const side = board[from]!.color;
  const next = moved(board, from, to);
  if (inCheck(next, side)) return null; // pinned, or the king would step into an attack
  const promo = next[to]!.type !== board[from]!.type ? VALUE.q - VALUE.p : 0;
  return VALUE[board[to]!.type] + promo - exchangeGain(next, to, other(side));
}

/** Static exchange: material `side` wins by starting captures on a square. 0 if capturing does not pay. */
export function exchangeGain(board: Board, target: number, side: Side): number {
  for (const from of attackers(board, target, side)) {
    const gain = captureGain(board, from, target);
    if (gain !== null) return Math.max(0, gain); // cheapest legal capturer
  }
  return 0;
}

/** Pieces of `color` that the other side could win right now by simple captures. Most valuable first. */
export function hangingPieces(fen: string, color: Side): (Target & { gain: number; defended: boolean })[] {
  const board = readBoard(fen);
  return board
    .flatMap((p, s) => {
      if (!p || p.color !== color || p.type === "k") return [];
      const gain = exchangeGain(board, s, other(color));
      return gain > 0 ? [{ ...p, square: sqName(s), gain, defended: attackers(board, s, color).length > 0 }] : [];
    })
    .sort((a, b) => b.gain - a.gain);
}

/** Best simple capture for `side` anywhere on the board. */
function bestCapture(board: Board, side: Side): number {
  let best = 0;
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (p && p.color !== side && p.type !== "k") best = Math.max(best, exchangeGain(board, s, side));
  }
  return best;
}

/**
 * The piece a move really offers: the opponent has a legal capture that nets 2+ points even after our best capture in
 * return and after counting what the move itself took. Pieces that were already being lost do not count.
 */
export function sacrifice(fenBefore: string, uci: string): (Target & { cost: number }) | null {
  const g = new Chess(fenBefore);
  const me = g.turn();
  const before = readBoard(fenBefore);
  const from = sq(uci);
  if (exchangeGain(before, from, other(me)) > 0) return null;
  const move = play(g, uci);
  const taken = move.captured ? VALUE[move.captured] : 0;
  let worst: (Target & { cost: number }) | null = null;
  for (const m of g.moves({ verbose: true })) {
    if (!m.captured || m.captured === "p") continue;
    if (m.to !== move.to && exchangeGain(before, sq(m.to), other(me)) > 0) continue;
    const cost = VALUE[m.captured] - bestCapture(readBoard(m.after), me) - taken;
    if (cost >= 2 && cost > (worst?.cost ?? 0)) worst = { type: m.captured, color: me, square: m.to, cost };
  }
  return worst;
}

export type Motif =
  | { kind: "fork"; targets: Target[] }
  | { kind: "pin" | "skewer"; front: Target; back: Target }
  | { kind: "discovered"; by: Target; target: Target }
  | { kind: "trapped"; target: Target };

/** The tactic a move creates, if there is a clear one. The moved piece must be safe where it lands. */
export function findMotif(fenBefore: string, uci: string): Motif | null {
  const g = new Chess(fenBefore);
  const me = g.turn();
  const before = readBoard(fenBefore);
  play(g, uci);
  if (g.isGameOver()) return null;
  const board = readBoard(g.fen());
  const from = sq(uci);
  const to = sq(uci.slice(2));
  const mover = board[to]!;
  const at = (s: number): Target => ({ ...board[s]!, square: sqName(s) });
  const pays = (a: number, b: number) => board[b]!.type === "k" || (captureGain(board, a, b) ?? 0) >= 2;
  const enemy = (s: number) => board[s]!.color !== me;

  // Discovered attack: a line piece behind the moved one now hits something new.
  for (let s = 0; s < 64; s++) {
    if (s === to || board[s]?.color !== me || before[s]?.type !== board[s]!.type || !slideDirs(board[s]!.type).length) continue;
    const old = hits(before, s);
    if (!old.includes(from)) continue;
    const hit = hits(board, s).find((t) => enemy(t) && !old.includes(t) && pays(s, t));
    if (hit !== undefined) return { kind: "discovered", by: at(s), target: at(hit) };
  }

  if (exchangeGain(board, to, other(me)) > 0) return null;

  const targets = hits(board, to).filter((t) => enemy(t) && board[t]!.type !== "p" && pays(to, t));
  if (targets.length >= 2) {
    return { kind: "fork", targets: targets.map(at).sort((a, b) => VALUE[b.type] - VALUE[a.type]) };
  }

  for (const [f, r] of slideDirs(mover.type)) {
    const [a, b] = ray(board, to, f, r);
    if (a === undefined || b === undefined || !enemy(a) || !enemy(b)) continue;
    const [front, back] = [board[a]!, board[b]!];
    if (front.type === "p" || back.type === "p") continue;
    if (VALUE[front.type] > VALUE[back.type]) {
      // The front piece has to run, and the one behind must then really be winnable.
      const gone = board.slice();
      gone[a] = null;
      if (pays(to, a) && (captureGain(gone, to, b) ?? 0) >= 2) return { kind: "skewer", front: at(a), back: at(b) };
    } else if (back.type === "k" || (VALUE[back.type] > VALUE[front.type] && VALUE[back.type] > VALUE[mover.type])) {
      return { kind: "pin", front: at(a), back: at(b) };
    }
  }

  const trapped = g.inCheck() ? undefined : hits(board, to).find((t) => enemy(t) && isTrapped(g.fen(), sqName(t)));
  return trapped === undefined ? null : { kind: "trapped", target: at(trapped) };
}

/** A piece (not pawn or king) of the side to move that is being won and has no safe square to go to. */
export function isTrapped(fen: string, square: string): boolean {
  const g = new Chess(fen);
  const me = g.turn();
  const board = readBoard(fen);
  const p = board[sq(square)];
  if (!p || p.color !== me || p.type === "p" || p.type === "k" || exchangeGain(board, sq(square), other(me)) < 2) return false;
  return g
    .moves({ verbose: true })
    .filter((m) => m.from === square)
    .every((m) => exchangeGain(readBoard(m.after), sq(m.to), other(me)) - (m.captured ? VALUE[m.captured] : 0) >= 2);
}

/** Checkmate along the back rank with the king shut in by its own pieces. */
export function isBackRankMate(fen: string): boolean {
  const g = new Chess(fen);
  if (!g.isCheckmate()) return false;
  const me = g.turn();
  const board = readBoard(fen);
  const king = board.findIndex((p) => p?.type === "k" && p.color === me);
  const home = me === "w" ? 0 : 7;
  if (Math.floor(king / 8) !== home) return false;
  const byRank = attackers(board, king, other(me)).some((s) => Math.floor(s / 8) === home && "rq".includes(board[s]!.type));
  const front = [-1, 0, 1].map((f) => step(king, f, me === "w" ? 1 : -1)).filter((s): s is number => s !== null);
  return byRank && front.filter((s) => board[s]?.color === me).length >= 2;
}

/** Material balance for `side`. */
export function material(fen: string, side: Side): number {
  return readBoard(fen).reduce((n, p) => n + (!p || p.type === "k" ? 0 : p.color === side ? VALUE[p.type] : -VALUE[p.type]), 0);
}

/** Material change for `side` at the end of a line, letting the side to move make its best simple capture first. */
export function materialAtEnd(fen: string, pv: string[], side: Side, maxPlies = 10): number {
  const g = new Chess(fen);
  for (const uci of pv.slice(0, maxPlies)) play(g, uci);
  const pending = bestCapture(readBoard(g.fen()), g.turn());
  return material(g.fen(), side) - material(fen, side) + (g.turn() === side ? pending : -pending);
}

/**
 * Material `side` gains or loses along an engine line, read at the last calm moment (no check, no profitable capture
 * waiting), so a line cut off in the middle of a trade does not count as winning a piece. Null if it never calms down.
 */
export function materialSwing(fen: string, pv: string[], side: Side, maxPlies = 10): number | null {
  const g = new Chess(fen);
  const start = material(fen, side);
  let swing: number | null = null;
  for (let i = 0; i <= Math.min(pv.length, maxPlies); i++) {
    if (i > 0) play(g, pv[i - 1]!);
    if (!g.inCheck() && bestCapture(readBoard(g.fen()), g.turn()) === 0) swing = material(g.fen(), side) - start;
  }
  return swing;
}

export const play = (g: Chess, uci: string) => g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** A UCI line as SAN. Stops quietly at the first move that does not fit. */
export function pvToSan(fen: string, pv: string[], max = 8): string[] {
  const g = new Chess(fen);
  const out: string[] = [];
  for (const uci of pv.slice(0, max)) {
    try {
      out.push(play(g, uci).san);
    } catch {
      break;
    }
  }
  return out;
}
