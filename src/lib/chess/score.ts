import type { Color, Score } from "./types";

/** Lichess's published win-probability curve (scalachess WinPercent). 0..100 for White. */
export function winPercent(s: Score): number {
  const cp = s.mate !== null ? (s.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, s.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export const winPercentFor = (s: Score, c: Color) => (c === "white" ? winPercent(s) : 100 - winPercent(s));

/** Lichess's per-move accuracy from the mover's win% before and after. */
export function moveAccuracy(before: number, after: number): number {
  if (after >= before) return 100;
  return Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411 + 1));
}
/** "+1.3", "-0.4", "M4", "-M2" (White's view). */
export function formatScore(s: Score): string {
  if (s.mate !== null) return s.mate < 0 ? `-M${-s.mate}` : `M${s.mate}`;
  // Round first, so a tiny negative score reads "0.0" and not "-0.0".
  const p = Math.round((s.cp ?? 0) / 10) / 10 || 0;
  return `${p > 0 ? "+" : ""}${p.toFixed(1)}`;
}
/** FEN without the move counters: the key for the book, cards and names. */
export const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");
