import type { Color } from "@/lib/chess/types";

export type Outcome = "win" | "loss" | "draw" | "unknown";
export function outcomeOf(result: string, me: Color): Outcome {
  if (result === "1/2-1/2") return "draw";
  if (result !== "1-0" && result !== "0-1") return "unknown";
  return (result === "1-0") === (me === "white") ? "win" : "loss";
}
export const OUTCOME = {
  win: { label: "Won", tone: "good" }, loss: { label: "Lost", tone: "bad" }, draw: { label: "Draw", tone: "neutral" }, unknown: { label: "Open", tone: "neutral" },
} as const;
export const formatDate = (t: number) => {
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};
/** "5. " or "5... " for a 1-based ply. */
export const moveNo = (ply: number) => `${Math.ceil(ply / 2)}${ply % 2 ? "." : "..."}`;
export const sourceName = (s: string) => ({ chesscom: "chess.com", lichess: "Lichess", stockshushi: "Played here", pgn: "Pasted" })[s] ?? s;
