"use client";
import type { EngineResult } from "@/lib/chess/types";

/* CONTRACT. Implementations: ./stockfish.ts and ./maia.ts */
export interface AnalyseOptions {
  /** Default 14. */
  depth?: number;
  /** Hard cap in ms; whichever limit is hit first ends the search. */
  movetimeMs?: number;
  multiPv?: number;
  /** Called as the search deepens. */
  onUpdate?: (r: EngineResult) => void;
  /** Aborting rejects with an AbortError and frees the engine for the next job. */
  signal?: AbortSignal;
}
/** Queued: calls run one at a time on one shared worker. Scores are White's view. */
export async function analyse(fen: string, opts?: AnalyseOptions): Promise<EngineResult> {
  return (await import("./stockfish")).analyse(fen, opts);
}
/** Human-like move from Maia-3 at a rating (falls back to weakened Stockfish if the model cannot load). */
export async function humanMove(fen: string, opts: { elo: number; oppElo?: number; signal?: AbortSignal }): Promise<{ uci: string; source: "maia" | "stockfish" }> {
  return (await import("./maia")).humanMove(fen, opts);
}
/** Maia's move probabilities, best first: "how likely is a human at this rating to play this". */
export async function humanPolicy(fen: string, opts: { elo: number; oppElo?: number }): Promise<{ uci: string; p: number }[]> {
  return (await import("./maia")).humanPolicy(fen, opts);
}
