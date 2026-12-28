import { Chess } from "chess.js";
import { resultScore, sideToMove, winLoss } from "@/lib/chess/classify";
import { explain, explainBadMove } from "@/lib/chess/explain";
import { pvToSan } from "@/lib/chess/tactics";
import type { Arrow, Score } from "@/lib/chess/types";
import { analyse } from "@/lib/engine";

/** A move this close to the best one counts as good. */
const CLOSE_CP = 50;

/** Mate counts as a very large score, faster mates a little more. */
const value = (s: Score, white: boolean) => (s.mate !== null ? Math.sign(s.mate) * (10_000 - Math.abs(s.mate)) : s.cp ?? 0) * (white ? 1 : -1);

export interface Verdict { good: boolean; text: string; arrows: Arrow[]; bestUci: string; bestSan: string; /** Other good moves, SAN. */ also: string[] }

export async function judgeMove(fen: string, uci: string, opts: { depth: number; signal?: AbortSignal }): Promise<Verdict> {
  const limit = { depth: opts.depth, movetimeMs: 3000, signal: opts.signal };
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const before = await analyse(fen, { ...limit, multiPv: 3 });
  const after = await analyse(c.fen(), limit);
  const white = sideToMove(fen) === "white";
  const best = before.lines[0]!;
  const scoreAfter = resultScore(after);
  // Two separate searches never agree exactly, so the engine's own choice is good by definition.
  // Far ahead, centipawns stop meaning much: there the winning chances decide.
  const good = best.pv[0] === uci || value(best, white) - value(scoreAfter, white) <= CLOSE_CP || (value(best, white) > 600 && winLoss({ fenBefore: fen, playedUci: uci, before, scoreAfter }) < 3);
  const close = before.lines.filter((l) => l.pv[0] !== uci && value(best, white) - value(l, white) <= CLOSE_CP).map((l) => pvToSan(fen, l.pv, 1)[0]!);
  return {
    good,
    ...(good ? explain({ fenBefore: fen, playedUci: uci, before, after, cls: best.pv[0] === uci ? "best" : "excellent" }) : explainBadMove(fen, uci, before, after)),
    bestUci: best.pv[0]!, bestSan: pvToSan(fen, best.pv, 1)[0]!, also: close,
  };
}
