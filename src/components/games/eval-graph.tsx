"use client";
import { useState } from "react";
import { formatScore, winPercentFor } from "@/lib/chess/score";
import type { Color, MoveReview } from "@/lib/chess/types";
import { classOf } from "./class-badge";

const KEY = new Set(["brilliant", "great", "mistake", "miss", "blunder"]);

/** Win chance over the game, seen from my side: up is good for me. Click to jump. */
export function EvalGraph({ moves, total, ply, me, onPick }: { moves: MoveReview[]; total: number; ply: number; me: Color; onPick: (ply: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(total, 1);
  const y = (p: number) => 100 - (p === 0 ? (moves[0] ? winPercentFor(moves[0].scoreBefore, me) : 50) : winPercentFor(moves[p - 1]!.scoreAfter, me));
  const pts = Array.from({ length: moves.length + 1 }, (_, p) => `${p},${y(p).toFixed(2)}`);
  const at = (e: React.PointerEvent | React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(moves.length, Math.round(((e.clientX - r.left) / r.width) * n)));
  };
  const h = hover !== null && hover > 0 ? moves[hover - 1] : null;
  return (
    <div className="relative h-20 shrink-0 cursor-pointer select-none" role="img" aria-label="Win chance through the game. Up is good for you."
      onPointerMove={(e) => setHover(at(e))} onPointerLeave={() => setHover(null)} onClick={(e) => onPick(at(e))}>
      <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full rounded-xl border border-line bg-bg">
        <polygon points={`0,50 ${pts.join(" ")} ${moves.length},50`} fill="var(--accent)" opacity=".2" />
        <line x1="0" x2={n} y1="50" y2="50" stroke="var(--ink3)" strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity=".6" />
        <polyline points={pts.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {hover !== null && <line x1={hover} x2={hover} y1="0" y2="100" stroke="var(--ink3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        <line x1={ply} x2={ply} y1="0" y2="100" stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      {moves.filter((m) => KEY.has(m.cls)).map((m) => (
        <span key={m.ply} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-raised" style={{ left: `${(m.ply / n) * 100}%`, top: `${Math.max(7, Math.min(93, y(m.ply)))}%`, background: classOf(m.cls).color }} />
      ))}
      <span className="absolute left-2 top-1 text-[10px] font-semibold text-ink3 pointer-events-none">You are better</span>
      {h && (
        <span className="absolute z-10 -top-8 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-raised px-2 py-1 text-xs font-semibold shadow-soft pointer-events-none" style={{ left: `${Math.max(14, Math.min(86, (hover! / n) * 100))}%` }}>
          {Math.ceil(h.ply / 2)}{h.color === "white" ? "." : "..."} {h.san} <span className="text-ink2 tabular-nums">{formatScore(h.scoreAfter)}</span>
        </span>
      )}
    </div>
  );
}
