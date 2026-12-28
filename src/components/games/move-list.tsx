"use client";
import { useEffect, useRef } from "react";
import type { MoveReview } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { ClassBadge } from "./class-badge";

export function MoveList({ line, moves, ply, onPick }: { line: { san: string }[]; moves: MoveReview[]; ply: number; onPick: (ply: number) => void }) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [ply]);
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
        <li key={i} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 scroll-my-2"><span className="text-right pr-1 text-ink3 tabular-nums">{i + 1}.</span>{cell(i * 2 + 1)}{cell(i * 2 + 2)}</li>
      ))}
    </ol>
  );
}
