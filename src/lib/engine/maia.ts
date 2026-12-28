/*
 * Human-like moves from Maia-3 (CSSLab, University of Toronto, https://maiachess.com).
 * Board encoding, move table and model come from github.com/CSSLab/maia-platform-frontend, AGPL-3.0.
 */
import { Chess } from "chess.js";
import { winPercentFor } from "@/lib/chess/score";
import moveTable from "./data/all_moves_maia3.json";
import { analyse } from "./stockfish";

type Policy = { uci: string; p: number }[];
interface HumanOptions {
  elo: number;
  oppElo?: number;
  signal?: AbortSignal;
}

const MOVE_INDEX = moveTable as Record<string, number>;
const PIECES = "PNBRQKpnbrqk";
/** Includes the first model load. */
const TIMEOUT_MS = 30_000;
/** Below 1 = closer to the most common human move. Keeps variety but trims the odd ones. */
const TEMPERATURE = 0.8;

export async function humanMove(fen: string, opts: HumanOptions): Promise<{ uci: string; source: "maia" | "stockfish" }> {
  opts.signal?.throwIfAborted();
  try {
    const policy = await humanPolicy(fen, opts);
    opts.signal?.throwIfAborted();
    return { uci: sample(policy), source: "maia" };
  } catch (e) {
    opts.signal?.throwIfAborted();
    console.warn("Maia is not available, using weakened Stockfish.", e);
    return { uci: await weakStockfish(fen, opts), source: "stockfish" };
  }
}

export async function humanPolicy(fen: string, opts: HumanOptions): Promise<Policy> {
  const moves = legalUci(fen);
  const black = fen.split(" ")[1] === "b";
  const logits = await infer(boardTokens(fen), maiaElo(opts.elo), maiaElo(opts.oppElo ?? opts.elo));
  // Maia always sees the board as White, so Black's moves are looked up upside down.
  return softmax(moves.map((uci) => ({ uci, score: logits[MOVE_INDEX[black ? mirrorMove(uci) : uci]!]! })));
}

/**
 * Maia-3 was trained on Lichess ratings, which run higher than chess.com's at club level.
 * Same rough offsets as lichessBand() in settings.ts, joined up so there are no jumps:
 * +250 up to 1500, shrinking to +50 at 2200 and above.
 */
export function maiaElo(chesscom: number): number {
  const offset = 250 - 200 * Math.min(1, Math.max(0, (chesscom - 1500) / 700));
  return Math.min(2600, Math.max(600, Math.round(chesscom + offset)));
}

export const mirrorMove = (uci: string) => uci[0]! + (9 - +uci[1]!) + uci[2]! + (9 - +uci[3]!) + uci.slice(4);

/** 64 squares (a1, b1, ... h8) x 12 pieces, own pieces first. With Black to move the board is flipped and colours swapped. */
export function boardTokens(fen: string): Float32Array {
  const [board, turn] = fen.split(" ");
  const black = turn === "b";
  const out = new Float32Array(64 * 12);
  board!.split("/").forEach((row, i) => {
    const rank = black ? i : 7 - i;
    let file = 0;
    for (const c of row) {
      if (c >= "1" && c <= "8") file += +c;
      else out[(rank * 8 + file++) * 12 + ((PIECES.indexOf(c) + (black ? 6 : 0)) % 12)] = 1;
    }
  });
  return out;
}

function legalUci(fen: string): string[] {
  const moves = new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));
  if (!moves.length) throw new Error("No legal moves in this position");
  return moves;
}

function softmax(items: { uci: string; score: number }[]): Policy {
  const max = Math.max(...items.map((i) => i.score));
  const exp = items.map((i) => ({ uci: i.uci, p: Math.exp(i.score - max) }));
  const sum = exp.reduce((a, b) => a + b.p, 0);
  return exp.map((e) => ({ uci: e.uci, p: e.p / sum })).sort((a, b) => b.p - a.p);
}

/** Random pick by probability, never a move that hardly any human would play. `policy` is sorted. */
export function sample(policy: Policy, random = Math.random): string {
  const floor = Math.max(0.02, policy[0]!.p * 0.08);
  const kept = policy.filter((m, i) => i === 0 || m.p >= floor).map((m) => ({ uci: m.uci, w: m.p ** (1 / TEMPERATURE) }));
  let r = random() * kept.reduce((a, b) => a + b.w, 0);
  for (const m of kept) if ((r -= m.w) <= 0) return m.uci;
  return kept[0]!.uci;
}

/** Shallow Stockfish that picks among its top moves, more loosely at lower ratings. */
async function weakStockfish(fen: string, { elo, signal }: HumanOptions): Promise<string> {
  const { lines } = await analyse(fen, { depth: elo < 1200 ? 4 : elo < 1800 ? 7 : 10, multiPv: 6, movetimeMs: 2_000, signal });
  if (!lines.length) throw new Error("No legal moves in this position");
  const color = fen.split(" ")[1] === "w" ? "white" : "black";
  const spread = Math.min(12, Math.max(1.5, (2400 - elo) / 150)); // win% that counts as "about as good"
  return sample(softmax(lines.map((l) => ({ uci: l.pv[0]!, score: winPercentFor(l, color) / spread }))));
}

/* ---------- Worker ---------- */

type Reply = { id: number; logits?: Float32Array; error?: string };
let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, (r: Reply) => void>();

function infer(tokens: Float32Array, eloSelf: number, eloOppo: number): Promise<Float32Array> {
  worker ??= startWorker();
  const w = worker;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reset("Maia took too long to answer"), TIMEOUT_MS);
    pending.set(id, (r) => {
      clearTimeout(timer);
      pending.delete(id);
      if (r.logits) return resolve(r.logits);
      reject(new Error(r.error));
      if (worker === w) reset(r.error!); // the model did not load or run, so the next call starts afresh
    });
    w.postMessage({ id, tokens, eloSelf, eloOppo }, [tokens.buffer]);
  });
}

function startWorker(): Worker {
  const w = new Worker("/maia-worker.js");
  w.onmessage = ({ data }: MessageEvent<Reply>) => pending.get(data.id)?.(data);
  w.onerror = (e) => {
    e.preventDefault?.();
    if (worker === w) reset(e.message || "Maia worker crashed");
  };
  return w;
}

function reset(error: string) {
  worker?.terminate();
  worker = null;
  for (const [id, settle] of [...pending]) settle({ id, error });
}
