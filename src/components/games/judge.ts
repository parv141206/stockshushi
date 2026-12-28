"use client";
import { Chess } from "chess.js";
import { analyse } from "@/lib/engine";
import { resultScore, sideToMove } from "@/lib/chess/classify";
import { explainBadMove } from "@/lib/chess/explain";
import { winPercentFor } from "@/lib/chess/score";

const TIE = 2;
/** Keeps the answer quick on a hard position. */
const CAP_MS = 4000;

/** Applies a UCI move. Null when it is not legal. */
export function playUci(fen: string, uci: string): { san: string; uci: string; fen: string } | null {
  const c = new Chess(fen);
  try {
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { san: m.san, uci: m.lan, fen: c.fen() };
  } catch { return null; }
}

export interface Verdict { ok: boolean; san: string; fenAfter: string; /** Why not, when it is wrong. Never gives the answer away. */ why: string }

/** Is this move as good as the best one? Known answers are instant, anything else goes to the engine. */
export async function judgeMove(q: { fen: string; uci: string; bestUci: string | null; accept: string[]; depth: number; signal?: AbortSignal }): Promise<Verdict> {
  const played = playUci(q.fen, q.uci);
  if (!played) throw new Error("That move is not legal here.");
  const base = { san: played.san, fenAfter: played.fen };
  if (q.uci === q.bestUci || q.accept.includes(q.uci) || played.san.endsWith("#")) return { ...base, ok: true, why: "" };
  const me = sideToMove(q.fen);
  const opts = { depth: q.depth, movetimeMs: CAP_MS, signal: q.signal };
  const before = await analyse(q.fen, opts);
  const after = await analyse(played.fen, opts);
  const ok = winPercentFor(resultScore(before), me) - winPercentFor(resultScore(after), me) <= TIE;
  return { ...base, ok, why: ok ? "" : explainBadMove(q.fen, q.uci, before, after).text };
}
