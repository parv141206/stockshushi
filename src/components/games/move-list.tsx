"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { MoveReview } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { ClassBadge } from "./class-badge";
import { moveNo } from "./format";

export function MoveList({ line, moves, ply, onPick, side, onSide, onLeave }: {
  line: { san: string }[]; moves: MoveReview[]; ply: number; onPick: (ply: number) => void;
  /** A line that left the game after `from` moves, listed right there. */
  side: { from: number; moves: { san: string }[]; at: number; kind: "whatif" | "best" } | null; onSide: (at: number) => void; onLeave: () => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [ply]);
  const branch = useRef<HTMLDivElement>(null);
  useEffect(() => { branch.current?.scrollIntoView({ block: "nearest" }); }, [side?.from, side?.moves.length]);
  const sideRow = side && Math.min(Math.floor(side.from / 2), Math.ceil(line.length / 2) - 1);
  const cell = (p: number) => {
    const m = line[p - 1];
    if (!m) return <span />;
    const cls = moves[p - 1]?.cls;
    return (
      <button ref={p === ply ? active : undefined} type="button" onClick={() => onPick(p)} aria-current={p === ply ? "step" : undefined}
        className={cn("h-8 px-2 flex items-center gap-2 rounded-lg text-left font-semibold hover:bg-bg", p === ply && "bg-accent-soft hover:bg-accent-soft")}>
        {cls ? <ClassBadge cls={cls} size={17} /> : <span className="size-[17px]" />}{m.san}
      </button>
    );
  };
  return (
    <ol className="p-2 text-sm">
      {Array.from({ length: Math.ceil(line.length / 2) }, (_, i) => (
        <li key={i} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 scroll-my-2"><span className="text-right pr-1 text-ink3 tabular-nums">{i + 1}.</span>{cell(i * 2 + 1)}{cell(i * 2 + 2)}
          {side && i === sideRow && (
            <div ref={branch} className="col-span-3 ml-9 my-1 flex items-start gap-1 rounded-lg border-l-4 border-accent bg-bg px-2 py-1">
              <p className="flex-1 min-w-0 leading-6"><span className="text-xs text-ink2">{side.kind === "best" ? "Engine line" : "Your line"} </span>
                {side.moves.map((m, k) => (
                  <button key={k} type="button" onClick={() => onSide(k + 1)} className={cn("mr-1 rounded px-1 hover:bg-accent-soft", k + 1 === side.at && "bg-accent-soft font-bold")}>
                    {(k === 0 || (side.from + k) % 2 === 0) && <span className="text-ink3">{moveNo(side.from + k + 1)} </span>}{m.san}
                  </button>
                ))}
              </p>
              <button type="button" onClick={onLeave} aria-label="Close this line" title="Back to the game" className="size-6 shrink-0 grid place-items-center rounded text-ink2 hover:text-ink"><X className="size-4" /></button>
            </div>
          )}</li>
      ))}
    </ol>
  );
}
