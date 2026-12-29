import { Chess } from "chess.js";
import { resultScore, sideToMove } from "./classify";
import { winPercentFor } from "./score";
import type { EngineLine, EngineResult, Score } from "./types";

/** Where a move on the map came from. */
export type Origin = "game" | "engine" | "mine";
/** A score and how deep the search behind it was, so a better one can replace it. */
export interface DeepScore extends Score { depth: number }
export interface TreeNode {
  /** The UCI moves from the root, joined by spaces. The root is "". */
  key: string;
  parent: string | null;
  uci: string;
  san: string;
  fen: string;
  origin: Origin;
  score: DeepScore | null;
  kids: string[];
}
export type LineTree = Record<string, TreeNode>;
export const ROOT = "";

export const newTree = (fen: string): LineTree => ({ [ROOT]: { key: ROOT, parent: null, uci: "", san: "", fen, origin: "game", score: null, kids: [] } });
export const pathOf = (key: string) => (key ? key.split(" ") : []);

const deeper = (old: DeepScore | null, now: DeepScore | null) => (now && (!old || now.depth >= old.depth) ? now : old);

/** Adds moves one after another below `from`. Moves already there are kept and followed. `end` is the last position reached. */
export function addLine(tree: LineTree, from: string, moves: { uci: string; score?: DeepScore | null }[], origin: Origin): { tree: LineTree; end: string } {
  const out = { ...tree };
  let at = from;
  for (const { uci, score = null } of moves) {
    const parent = out[at]!;
    const c = new Chess(parent.fen);
    let m;
    try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
    const key = at ? `${at} ${m.lan}` : m.lan;
    const old = out[key];
    if (old) out[key] = { ...old, score: deeper(old.score, score) };
    else {
      out[key] = { key, parent: at, uci: m.lan, san: m.san, fen: c.fen(), origin, score, kids: [] };
      out[at] = { ...parent, kids: [...parent.kids, key] };
    }
    // The game comes first, so it runs along the top.
    if (origin === "game") out[at] = { ...out[at]!, kids: [key, ...out[at]!.kids.filter((k) => k !== key)] };
    at = key;
  }
  return { tree: out, end: at };
}

/** An engine line as moves for `addLine`. Its score holds all the way down; a mate count only fits the first move. */
export const lineMoves = (l: EngineLine, count: number) =>
  l.pv.slice(0, count).map((uci, i) => ({ uci, score: i === 0 || l.mate === null ? { cp: l.cp, mate: l.mate, depth: l.depth - 1 - i } : null }));

/** Stores a search of one position: its own score, and those of the replies on the map that the search covered. */
export function setResult(tree: LineTree, key: string, r: EngineResult): LineTree {
  const node = tree[key];
  if (!node || node.fen !== r.fen) return tree;
  const out = { ...tree };
  // Depth 0 means the game is over here, and nothing can improve on that.
  out[key] = { ...node, score: deeper(node.score, { ...resultScore(r), depth: r.lines.length ? r.depth : 99 }) };
  for (const l of r.lines) {
    const kid = out[key ? `${key} ${l.pv[0]}` : l.pv[0]!];
    if (kid) out[kid.key] = { ...kid, score: deeper(kid.score, { cp: l.cp, mate: l.mate, depth: l.depth - 1 }) };
  }
  return out;
}

/** The same map starting one move earlier: `uci` leads from `fen` to the old root. */
export function rootEarlier(tree: LineTree, fen: string, uci: string): LineTree {
  const { tree: out, end } = addLine(newTree(fen), ROOT, [{ uci, score: tree[ROOT]!.score }], "game");
  const under = (key: string) => (key ? `${end} ${key}` : end);
  for (const n of Object.values(tree)) {
    if (n.parent === null) out[end] = { ...out[end]!, kids: n.kids.map(under) };
    else out[under(n.key)] = { ...n, key: under(n.key), parent: under(n.parent), kids: n.kids.map(under) };
  }
  return out;
}

/** Without this position and everything after it. */
export function removeBranch(tree: LineTree, key: string): LineTree {
  const node = tree[key];
  if (!node || node.parent === null) return tree;
  const out = Object.fromEntries(Object.entries(tree).filter(([k]) => k !== key && !k.startsWith(`${key} `)));
  const parent = out[node.parent]!;
  out[parent.key] = { ...parent, kids: parent.kids.filter((k) => k !== key) };
  return out;
}

/** Win% the move into this position gave away, or null while a score is missing. */
export function lossOf(tree: LineTree, key: string): number | null {
  const node = tree[key];
  const parent = node?.parent != null ? tree[node.parent] : undefined;
  if (!node?.score || !parent?.score) return null;
  const mover = sideToMove(parent.fen);
  return Math.max(0, winPercentFor(parent.score, mover) - winPercentFor(node.score, mover));
}

/**
 * Column = moves from the root, row = place from top to bottom. A line runs straight along one row, with the other
 * replies below the move they answer, as high up as there is room in every column they need.
 */
export function layout(tree: LineTree): { at: Record<string, { col: number; row: number }>; cols: number; rows: number } {
  const at: Record<string, { col: number; row: number }> = {};
  /** First free row of each column. */
  const free: number[] = [];
  const place = (key: string, col: number, least: number) => {
    const line = [key];
    for (let k = tree[key]!.kids[0]; k !== undefined; k = tree[k]!.kids[0]) line.push(k);
    const row = Math.max(least, ...line.map((_, i) => free[col + i] ?? 0));
    line.forEach((k, i) => { at[k] = { col: col + i, row }; free[col + i] = row + 1; });
    for (let i = line.length - 1; i >= 0; i--) for (const k of tree[line[i]!]!.kids.slice(1)) place(k, col + i + 1, row + 1);
  };
  place(ROOT, 0, 0);
  return { at, cols: free.length, rows: Math.max(...free) };
}
