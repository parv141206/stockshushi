"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Small floating note, placed in percent of the nearest positioned parent. */
function Tip({ x, children, y }: { x: number; y: number; children: ReactNode }) {
  return <div className="absolute z-10 pointer-events-none -translate-y-full rounded-xl bg-ink text-bg text-xs font-semibold px-2.5 py-1.5 whitespace-nowrap shadow-lift" style={{ left: `${x}%`, top: y - 8, transform: `translate(${x < 12 ? 0 : x > 88 ? -100 : -50}%, -100%)` }}>{children}</div>;
}
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width)); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  return [ref, w] as const;
}

export interface Point { label: string; value: number; /** Under the axis; the label if absent. */ axis?: string }

/** One series over time, evenly spaced. Move the mouse to read any point. */
export function LineChart({ points, name, format = (v) => String(Math.round(v)), range, height = 200 }: { points: Point[]; name: string; format?: (v: number) => string; range?: [number, number]; height?: number }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const values = points.map((p) => p.value);
  const lo0 = Math.min(...values), hi0 = Math.max(...values), pad = Math.max(10, (hi0 - lo0) * 0.15);
  const [lo, hi] = range ?? [Math.floor((lo0 - pad) / 10) * 10, Math.ceil((hi0 + pad) / 10) * 10];
  const L = 40, R = 48, T = 12, B = 24;
  const x = (i: number) => L + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (w - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (height - T - B);
  const ticks = [lo, (lo + hi) / 2, hi];
  const last = points.length - 1;
  const h = hover === null ? null : points[hover]!;
  return (
    <div ref={ref} className="relative">
      <svg width={w} height={height} role="img" aria-label={`${name}, now ${format(points[last]!.value)}`} className="block"
        onPointerMove={(e) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; setHover(Math.max(0, Math.min(last, Math.round(((px - L) / Math.max(1, w - L - R)) * last)))); }} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink3)">{format(t)}</text></g>)}
        {h && <line x1={x(hover!)} x2={x(hover!)} y1={T} y2={height - B} stroke="var(--ink3)" />}
        <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(hover ?? last)} cy={y(points[hover ?? last]!.value)} r="5" fill="var(--accent)" stroke="var(--raised)" strokeWidth="2" />
        {hover === null && <text x={x(last) + 10} y={y(points[last]!.value) + 4} fontSize="13" fontWeight="700" fill="var(--ink)">{format(points[last]!.value)}</text>}
        <text x={L} y={height - 6} fontSize="11" fill="var(--ink3)">{points[0]!.axis ?? points[0]!.label}</text>
        {last > 0 && <text x={w - R} y={height - 6} textAnchor="end" fontSize="11" fill="var(--ink3)">{points[last]!.axis ?? points[last]!.label}</text>}
      </svg>
      {h && <Tip x={(x(hover!) / w) * 100} y={y(h.value)}>{format(h.value)}<span className="font-normal opacity-80"> · {h.label}</span></Tip>}
      <table className="sr-only"><caption>{name}</caption><tbody>{points.slice(-30).map((p, i) => <tr key={i}><th scope="row">{p.label}</th><td>{format(p.value)}</td></tr>)}</tbody></table>
    </div>
  );
}

const CELL = 14, GAP = 3;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One square per day for the last year, weeks as columns, Monday on top. */
export function Heatmap({ xp, goal }: { xp: Map<string, number>; goal: number }) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string; day: string } | null>(null);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 52 * 7);
  const days: { key: string; date: Date; week: number; row: number }[] = [];
  for (let i = 0, d = new Date(start); d <= today; i++, d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12)) days.push({ key: iso(d), date: d, week: Math.floor(i / 7), row: i % 7 });
  // Four steps of one hue, tied to the user's own goal: some, half, met, well over.
  const mix = (v: number) => (v <= 0 ? "var(--line)" : `color-mix(in oklab, var(--accent) ${v < goal / 2 ? 35 : v < goal ? 58 : v < goal * 2 ? 80 : 100}%, var(--raised))`);
  const W = 53 * (CELL + GAP) + 30;
  const months = days.filter((d) => d.row === 0 && d.date.getDate() <= 7 && d.week < 52);
  return (
    <div className="overflow-x-auto">
      <div className="relative" style={{ width: W }}>
        <svg width={W} height={7 * (CELL + GAP) + 20} role="img" aria-label={`XP per day, ${xp.size} active days in the last year`} onPointerLeave={() => setTip(null)}>
          {months.map((m) => <text key={m.key} x={30 + m.week * (CELL + GAP)} y={11} fontSize="11" fill="var(--ink3)">{m.date.toLocaleDateString("en", { month: "short" })}</text>)}
          {["Mon", "Wed", "Fri"].map((t, i) => <text key={t} x={0} y={20 + i * 2 * (CELL + GAP) + 11} fontSize="11" fill="var(--ink3)">{t}</text>)}
          {days.map((d) => {
            const x = 30 + d.week * (CELL + GAP), y = 18 + d.row * (CELL + GAP), v = xp.get(d.key) ?? 0;
            return <rect key={d.key} x={x} y={y} width={CELL} height={CELL} rx="4" fill={mix(v)} stroke={tip?.day === d.key ? "var(--ink)" : "none"} onPointerEnter={() => setTip({ x: ((x + CELL / 2) / W) * 100, y, day: d.key, text: `${v} XP · ${d.date.toLocaleDateString("en", { day: "numeric", month: "short" })}` })} />;
          })}
        </svg>
        {tip && <Tip x={tip.x} y={tip.y + (tip.y < 40 ? 62 : 0)}>{tip.text}</Tip>}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-ink2 mt-1">Less{[0, goal / 4, goal * 0.75, goal, goal * 2].map((v) => <span key={v} className="size-3.5 rounded" style={{ background: mix(v) }} />)}More<span className="ml-2">The two strongest shades mean you met your {goal} XP goal.</span></div>
    </div>
  );
}

/** Horizontal bars with the number written out, so nothing depends on colour. */
export function Bars({ rows, className }: { rows: { key: string; label: ReactNode; value: number; text: string; action?: ReactNode }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 items-center text-sm">
          <span className="font-semibold truncate">{r.label}</span><span className="text-ink2 tabular-nums">{r.text}{r.action && <span className="ml-3">{r.action}</span>}</span>
          <span className="col-span-2 h-2.5 rounded-r bg-line overflow-hidden"><span className="block h-full rounded-r bg-accent" style={{ width: `${Math.max(0, Math.min(1, r.value)) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}
