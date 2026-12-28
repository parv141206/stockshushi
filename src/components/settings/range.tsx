"use client";
import { useEffect, useState } from "react";

/** Slider that shows changes at once but reports only when the user lets go. */
export function Range({ value, min, max, step, label, onCommit, format = String }: { value: number; min: number; max: number; step: number; label: string; onCommit: (v: number) => void; format?: (v: number) => string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => { if (v !== value) onCommit(v); };
  return (
    <div className="flex items-center gap-4">
      <input type="range" min={min} max={max} step={step} value={v} aria-label={label} aria-valuetext={format(v)} className="flex-1 h-6 accent-accent cursor-pointer"
        onChange={(e) => setV(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <output className="min-w-16 text-right font-display font-black text-xl tabular-nums">{format(v)}</output>
    </div>
  );
}
