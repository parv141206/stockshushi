"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Arrow, Color } from "@/lib/chess/types";

/** Works like chess.com: orange is the plain arrow, red the plain square. Shift is green, Ctrl red or orange, Alt blue. */
type Ink = "orange" | "red" | "green" | "blue";
export interface Shape { from: string; to?: string; ink: Ink }

const HEX: Record<Ink, string> = { orange: "#ffaa00", red: "#f5553c", green: "#7fb53a", blue: "#3fa9e8" };
const GIVEN: Record<NonNullable<Arrow["color"]>, string> = { green: "#6fae3a", red: "#e5432d", blue: "#2f95dc", yellow: "#ffaa00" };
const inkOf = (e: MouseEvent, square: boolean): Ink => (e.shiftKey ? "green" : e.altKey ? "blue" : e.ctrlKey || e.metaKey ? (square ? "orange" : "red") : square ? "red" : "orange");

/** Same shape again: the same colour removes it, another colour repaints it. */
export function toggle(shapes: Shape[], s: Shape): Shape[] {
  const old = shapes.find((x) => x.from === s.from && x.to === s.to);
  const rest = shapes.filter((x) => x !== old);
  return old?.ink === s.ink ? rest : [...rest, s];
}

/** Right button draws, a left click wipes, and so does any change of position. */
export function useDrawing(fen: string, orientation: Color) {
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [live, setLive] = useState<Shape | null>(null);
  const start = useRef<{ from: string; el: Element } | null>(null);

  const squareAt = useCallback((el: Element, e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return orientation === "white" ? "abcdefgh"[x]! + (8 - y) : "abcdefgh"[7 - x]! + (y + 1);
  }, [orientation]);

  useEffect(() => { setShapes([]); setLive(null); start.current = null; }, [fen]);

  useEffect(() => {
    const read = (e: MouseEvent): Shape | null => {
      const s = start.current;
      const to = s && squareAt(s.el, e);
      if (!s || !to) return null;
      return to === s.from ? { from: s.from, ink: inkOf(e, true) } : { from: s.from, to, ink: inkOf(e, false) };
    };
    const move = (e: MouseEvent) => { if (start.current) setLive(read(e)); };
    const up = (e: MouseEvent) => {
      if (!start.current || e.button !== 2) return;
      const s = read(e);
      start.current = null;
      setLive(null);
      if (s) setShapes((x) => toggle(x, s));
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, [squareAt]);

  // Capture phase: a right click must never reach the board as a click on a piece.
  const onMouseDownCapture = (e: React.MouseEvent) => {
    if (e.button === 0) {
      // Left button in the middle of a drawing calls it off.
      start.current = null; setLive(null); setShapes((x) => (x.length ? [] : x));
      return;
    }
    if (e.button !== 2) return;
    e.preventDefault(); e.stopPropagation();
    const from = squareAt(e.currentTarget, e);
    if (from) { start.current = { from, el: e.currentTarget }; setLive({ from, ink: inkOf(e.nativeEvent, true) }); }
  };
  const own = useMemo(() => (live ? [...shapes, live] : shapes), [shapes, live]);
  return { own, handlers: { onMouseDownCapture, onContextMenu: (e: React.MouseEvent) => e.preventDefault() } };
}

/** Squares are 100 units wide. */
function center(sq: string, o: Color): [number, number] {
  const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
  return [(o === "white" ? f : 7 - f) * 100 + 50, (o === "white" ? 7 - r : r) * 100 + 50];
}

/** Outline of an arrow. Knight moves turn a corner, long leg first. */
export function arrowPoints(from: string, to: string, o: Color): string {
  const [x1, y1] = center(from, o), [x2, y2] = center(to, o);
  const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
  const W = 11, HEAD_W = 26, HEAD = 36, GAP = 34;
  const knight = (dx === 100 && dy === 200) || (dx === 200 && dy === 100);
  const corner: [number, number] = knight ? (dx > dy ? [x2, y1] : [x1, y2]) : [x1, y1];
  // Unit vectors: a = first leg, b = last leg, and their left-hand normals.
  const unit = (p: number[], q: number[]) => { const l = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!); return [(q[0]! - p[0]!) / l, (q[1]! - p[1]!) / l] as const; };
  const b = unit(corner, [x2, y2]), nb = [b[1], -b[0]] as const;
  const at = (p: readonly number[], d: readonly number[], k: number, n: readonly number[], w: number) => [p[0]! + d[0]! * k + n[0]! * w, p[1]! + d[1]! * k + n[1]! * w];
  const tip = [x2, y2];
  const head = [at(tip, b, -HEAD, nb, W), at(tip, b, -HEAD, nb, HEAD_W), tip, at(tip, b, -HEAD, nb, -HEAD_W), at(tip, b, -HEAD, nb, -W)];
  let pts: number[][];
  if (knight) {
    const a = unit([x1, y1], corner), na = [a[1], -a[0]] as const;
    // Where the two edges on each side meet at the corner.
    const joint = (w: number) => [corner[0] + (na[0] + nb[0]) * w, corner[1] + (na[1] + nb[1]) * w];
    pts = [at([x1, y1], a, GAP, na, W), joint(W), ...head, joint(-W), at([x1, y1], a, GAP, na, -W)];
  } else pts = [at([x1, y1], b, GAP, nb, W), ...head, at([x1, y1], b, GAP, nb, -W)];
  return pts.map(([x, y]) => `${Math.round(x! * 10) / 10},${Math.round(y! * 10) / 10}`).join(" ");
}

/** Arrows and rings over the board: what the app points out first, the user's own arrows on top. */
export function Drawings({ orientation: o, own, given }: { orientation: Color; own: Shape[]; given: Arrow[] }) {
  const all = [...given.map((a) => ({ from: a.from, to: a.to, fill: GIVEN[a.color ?? "green"], mine: false })), ...own.filter((s) => s.to).map((s) => ({ from: s.from, to: s.to, fill: HEX[s.ink], mine: true }))];
  if (!all.length) return null;
  return (
    <svg viewBox="0 0 800 800" aria-hidden className="absolute inset-0 size-full pointer-events-none z-[5]">
      {all.map((s, i) => {
        const key = `${s.mine}${i}${s.from}${s.to ?? ""}`;
        if (s.to && s.to !== s.from) return <polygon key={key} data-shape={s.from + s.to} points={arrowPoints(s.from, s.to, o)} fill={s.fill} opacity={0.82} />;
        const [x, y] = center(s.from, o);
        return <circle key={key} data-shape={s.from} cx={x} cy={y} r={45} fill="none" stroke={s.fill} strokeWidth={8} opacity={0.85} />;
      })}
    </svg>
  );
}
