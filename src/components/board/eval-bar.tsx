"use client";
import type { Color, Score } from "@/lib/chess/types";
import { formatScore, winPercent } from "@/lib/chess/score";

/** Vertical bar; height comes from the parent (put it in a flex row next to the board, `self-stretch`). */
export function EvalBar({ score, orientation = "white" }: { score: Score | null; orientation?: Color }) {
  const w = score ? winPercent(score) : 50;
  const label = score ? formatScore(score) : "...";
  const whiteBottom = orientation === "white";
  return (
    <div role="img" aria-label={`Evaluation ${label}`} className="relative w-7 shrink-0 self-stretch rounded-lg overflow-hidden bg-[#3a3532] border border-line">
      <div className="absolute inset-x-0 bg-[#fbf8f2] transition-[height] duration-500 ease-out" style={{ height: `${w}%`, [whiteBottom ? "bottom" : "top"]: 0 }} />
      <span className={`absolute inset-x-0 text-center text-[10px] font-bold tabular-nums ${w >= 50 === whiteBottom ? "bottom-1" : "top-1"} ${w >= 50 ? "text-[#3a3532]" : "text-[#fbf8f2]"}`}>{label.replace(/^[+-]/, "")}</span>
    </div>
  );
}
