import { Chess } from "chess.js";
import { winPercentFor } from "./score";
import { exchangeGain, readBoard, sacrifice, sq } from "./tactics";
import type { Color, EngineResult, MoveClass, Score } from "./types";

export const sideToMove = (fen: string): Color => (fen.split(" ")[1] === "b" ? "black" : "white");

/** Score of a searched position. When the game is over there are no lines: mate counts as 1 for the winner, a draw as 0. */
export function resultScore(r: EngineResult): Score {
  const top = r.lines[0];
  if (top) return { cp: top.cp, mate: top.mate };
  if (new Chess(r.fen).isCheckmate()) return { cp: null, mate: sideToMove(r.fen) === "white" ? -1 : 1 };
  return { cp: 0, mate: null };
}

export interface ClassifyInput {
  fenBefore: string;
  playedUci: string;
  /** Search of fenBefore. Two or more lines are needed to spot "great" and "brilliant". */
  before: EngineResult;
  /** Score after the move, White's view. */
  scoreAfter: Score;
  isBook?: boolean;
  /** The opponent's previous move: win% they lost with it, and its UCI. */
  prevWinLoss?: number;
  prevUci?: string;
}

/** Win% (0..100) the mover gave away. The engine's own choice always counts as 0. */
export function winLoss({ playedUci, before, scoreAfter, fenBefore }: ClassifyInput): number {
  if (!before.lines[0] || before.lines[0].pv[0] === playedUci) return 0;
  const me = sideToMove(fenBefore);
  return Math.max(0, winPercentFor(before.lines[0], me) - winPercentFor(scoreAfter, me));
}

/** Cutoffs are chess.com's published expected-points table, here in win% (0.02 points = 2). */
export function classify(input: ClassifyInput): MoveClass {
  const { fenBefore, playedUci, before, scoreAfter, prevWinLoss = 0, prevUci } = input;
  if (input.isBook) return "book";
  const game = new Chess(fenBefore);
  const legal = game.moves().length;
  if (legal === 1) return "forced";

  const me = sideToMove(fenBefore);
  const loss = winLoss(input);
  const after = winPercentFor(scoreAfter, me);
  const best = before.lines[0];
  const isTop = !best || best.pv[0] === playedUci;
  const alternative = before.lines.find((l) => l.pv[0] !== playedUci);

  if (loss <= 2 && after >= 45 && alternative && winPercentFor(alternative, me) < 85 && sacrifice(fenBefore, playedUci)) return "brilliant";

  if (isTop) {
    const gap = best && alternative ? winPercentFor(best, me) - winPercentFor(alternative, me) : 0;
    const to = playedUci.slice(2, 4);
    const board = readBoard(fenBefore);
    // Taking back, or taking something that was simply hanging, is not a great find.
    const obvious = prevUci?.slice(2, 4) === to || (board[sq(to)] !== null && exchangeGain(board, sq(to), game.turn()) > 0);
    // "Only move" means every other move throws the advantage or the balance away, not that it wins a bit slower.
    const matters = alternative !== undefined && winPercentFor(alternative, me) < 70 && after >= 40;
    return gap >= 15 && matters && legal > 2 && !obvious ? "great" : "best";
  }
  if (loss <= 2) return "excellent";
  if (loss <= 5) return "good";
  if (loss <= 10) return "inaccuracy";
  // The opponent slipped and this move hands it straight back, without ending up worse than before their slip.
  if (prevWinLoss > 10 && after >= winPercentFor(best!, me) - prevWinLoss - 5) return "miss";
  return loss <= 20 ? "mistake" : "blunder";
}
