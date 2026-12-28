import { Chess } from "chess.js";
import { analyseAll } from "@/lib/engine/stockfish";
import { classify, resultScore, winLoss } from "./classify";
import { explain } from "./explain";
import { epd, moveAccuracy, winPercent, winPercentFor } from "./score";
import { pvToSan, readBoard } from "./tactics";
import type { Color, EngineResult, GameReview, MoveReview, Score } from "./types";

export interface ReviewOptions {
  pgn: string;
  /** Default 14. */
  depth?: number;
  /** Is the position after a move (as an epd) still known theory? Asked until the first "no". */
  isBook?: (epd: string) => boolean | Promise<boolean>;
  /** The user's side, so the other side's moves are explained as "their". */
  player?: Color;
  /** Called after each searched position with the moves reviewed so far. */
  onProgress?: (done: number, total: number, partial: MoveReview[]) => void;
  signal?: AbortSignal;
}

export async function reviewGame({ pgn, depth = 14, isBook, player, onProgress, signal }: ReviewOptions): Promise<GameReview> {
  const game = new Chess();
  game.loadPgn(pgn);
  const history = game.history({ verbose: true });
  if (!history.length) throw new Error("This game has no moves to review.");

  const moves: MoveReview[] = [];
  const total = history.length + 1;
  let bookPly = 0;
  let before: EngineResult;
  const scores: Score[] = [];

  await analyseAll([history[0]!.before, ...history.map((m) => m.after)], { depth, multiPv: 3, signal }, async (after, index) => {
    if (index === 0) {
      before = after;
      scores.push(resultScore(after));
      onProgress?.(1, total, moves);
      return;
    }
    const i = index - 1;
    const m = history[i]!;
    // The engine sees one position, not the game, so it cannot know about a repetition at the end.
    const scoreAfter: Score = i === history.length - 1 && game.isDraw() ? { cp: 0, mate: null } : resultScore(after);
    if (bookPly === i && (await isBook?.(epd(m.after)))) bookPly = i + 1;
    signal?.throwIfAborted();

    const uci = m.from + m.to + (m.promotion ?? "");
    const color: Color = m.color === "w" ? "white" : "black";
    const input = {
      fenBefore: m.before,
      playedUci: uci,
      before,
      scoreAfter,
      isBook: bookPly === i + 1,
      prevWinLoss: moves[i - 1]?.winLoss,
      prevUci: moves[i - 1]?.uci,
    };
    const cls = classify(input);
    const loss = winLoss(input);
    const best = before.lines[0];
    const bestLine = best ? pvToSan(m.before, best.pv) : [];
    const { text: explanation, arrows } = explain({ fenBefore: m.before, playedUci: uci, before, after, cls, player, recapture: !!m.captured && !!history[i - 1]?.captured && history[i - 1]!.to === m.to });
    moves.push({
      ply: i + 1,
      san: m.san,
      uci,
      fenBefore: m.before,
      fenAfter: m.after,
      color,
      scoreBefore: scores[i]!,
      scoreAfter,
      winLoss: loss,
      accuracy: moveAccuracy(loss, 0),
      cls,
      bestUci: best?.pv[0] ?? null,
      bestSan: bestLine[0] ?? null,
      bestLine,
      accept: before.lines.filter((l) => winPercentFor(best!, color) - winPercentFor(l, color) <= 2).map((l) => l.pv[0]!),
      phase: phaseOf(m.before, i + 1),
      explanation,
      arrows,
    });
    scores.push(scoreAfter);
    before = after;
    onProgress?.(i + 2, total, moves);
  });

  const counts: GameReview["counts"] = { white: {}, black: {} };
  for (const { color, cls } of moves) counts[color][cls] = (counts[color][cls] ?? 0) + 1;
  return { depth, accuracy: gameAccuracy(scores, moves[0]!.color), counts, bookPly, moves };
}

/** Piece counts follow Lichess's Divider: 6 or fewer pieces is an endgame, 10 or fewer or an emptied back rank a middlegame. */
export function phaseOf(fen: string, ply: number): MoveReview["phase"] {
  const board = readBoard(fen);
  const pieces = board.filter((p) => p && p.type !== "k" && p.type !== "p").length;
  if (pieces <= 6) return "endgame";
  const atHome = (row: number, c: "w" | "b") => board.slice(row * 8, row * 8 + 8).filter((p) => p?.color === c).length;
  return pieces <= 10 || atHome(0, "w") < 4 || atHome(7, "b") < 4 || ply > 30 ? "middlegame" : "opening";
}

/**
 * Lichess's published game accuracy (lila AccuracyPercent.gameAccuracy): the average of a mean weighted by how
 * volatile the game was around each move, and a harmonic mean, which punishes single terrible moves.
 * `scores` has one entry per position, the starting one included.
 */
export function gameAccuracy(scores: Score[], first: Color = "white"): { white: number; black: number } {
  const wins = scores.map(winPercent);
  const size = Math.min(8, Math.max(2, Math.floor((wins.length - 1) / 10)));
  const windows: number[][] = Array.from({ length: Math.max(0, Math.min(size, wins.length) - 2) }, () => wins.slice(0, size));
  for (let i = 0; i + size <= wins.length || i === 0; i++) windows.push(wins.slice(i, i + size));

  const per = { white: [] as { acc: number; w: number }[], black: [] as { acc: number; w: number }[] };
  for (let i = 0; i + 1 < wins.length; i++) {
    const white = (i % 2 === 0) === (first === "white");
    const [a, b] = [wins[i]!, wins[i + 1]!];
    per[white ? "white" : "black"].push({
      acc: white ? moveAccuracy(a, b) : moveAccuracy(100 - a, 100 - b),
      w: Math.min(12, Math.max(0.5, deviation(windows[i] ?? windows.at(-1)!))),
    });
  }
  const combine = (xs: { acc: number; w: number }[]) => {
    if (!xs.length) return 0;
    const weighted = xs.reduce((n, x) => n + x.acc * x.w, 0) / xs.reduce((n, x) => n + x.w, 0);
    const harmonic = xs.length / xs.reduce((n, x) => n + 1 / Math.max(1, x.acc), 0);
    return (weighted + harmonic) / 2;
  };
  return { white: combine(per.white), black: combine(per.black) };
}

function deviation(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((n, x) => n + (x - mean) ** 2, 0) / xs.length);
}
