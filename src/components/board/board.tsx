"use client";
import { Chessground } from "@lichess-org/chessground";
import type { Api } from "@lichess-org/chessground/api";
import type { Key } from "@lichess-org/chessground/types";
import { Chess, SQUARES } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { premoveDests } from "./premove";
import { Drawings, useDrawing } from "./drawing";
import { cn } from "@/lib/cn";
import { useSettings } from "@/lib/use-settings";
import type { Arrow, Color } from "@/lib/chess/types";

export type { Arrow };
export interface BoardProps {
  fen: string;
  orientation?: Color;
  /** Which side the user may move. "none" makes the board view-only. */
  movable?: Color | "both" | "none";
  /** Legal moves only, promotion included ("e7e8q"). If the move is wrong, leave `fen` unchanged and the piece slides back. */
  onMove?: (uci: string) => void;
  /** UCI of the last move, for highlighting. */
  lastMove?: string | null;
  arrows?: Arrow[];
  /** square -> "good" | "bad" | "hint" */
  marks?: Record<string, "good" | "bad" | "hint" | "pre">;
  /** Small round badge on a square, e.g. a move class in game review. */
  badge?: { square: string; node: React.ReactNode } | null;
  /** Set while the other side is to move: this side may queue moves. They arrive in `onMove` like any other, without a promotion. */
  premove?: Color;
  /** Right-click arrows and squares. Off for thumbnails. */
  drawable?: boolean;
  className?: string;
}

const PROMO = ["q", "n", "r", "b"] as const;
const NAMES = { q: "Queen", n: "Knight", r: "Rook", b: "Bishop" };

export function Board({ fen, orientation = "white", movable = "none", onMove, lastMove, arrows, marks, badge, premove, drawable = true, className }: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const cg = useRef<Api | null>(null);
  const cb = useRef(onMove);
  cb.current = onMove;
  const [promo, setPromo] = useState<{ from: string; to: string; color: Color } | null>(null);
  const [nonce, setNonce] = useState(0);
  const pieces = useSettings((s) => s.pieces);

  const { turn, dests, check } = useMemo(() => {
    if (premove) return { turn: premove, dests: premoveDests(fen, premove) as Map<Key, Key[]>, check: false };
    const c = new Chess(fen);
    const d = new Map<Key, Key[]>();
    for (const s of SQUARES) {
      const m = c.moves({ square: s, verbose: true });
      if (m.length) d.set(s as Key, [...new Set(m.map((x) => x.to as Key))]);
    }
    return { turn: (c.turn() === "w" ? "white" : "black") as Color, dests: d, check: c.inCheck() };
  }, [fen, premove]);

  useEffect(() => {
    const api = Chessground(el.current!, { ranksPosition: "left", animation: { enabled: true, duration: 180 }, premovable: { enabled: false }, drawable: { enabled: false } });
    cg.current = api;
    const ro = new ResizeObserver(() => api.redrawAll());
    ro.observe(el.current!);
    return () => { ro.disconnect(); api.destroy(); cg.current = null; };
  }, []);

  const draw = useDrawing(fen, orientation);
  /** Coloured squares go under the pieces, so the board itself paints them. */
  const squares = useRef(new Map<Key, string>());
  const drawn = useRef(draw.own);
  drawn.current = draw.own;
  const lastKey = lastMove ?? "";
  const marksKey = JSON.stringify(marks ?? {});
  useEffect(() => {
    const custom = new Map<Key, string>(Object.entries(JSON.parse(marksKey) as Record<string, string>).map(([k, v]) => [k as Key, `sq-${v}`]));
    squares.current = new Map(custom);
    for (const x of drawn.current) if (!x.to) custom.set(x.from as Key, `sq-own-${x.ink}`);
    const viewOnly = movable === "none";
    const unlocked = cg.current?.state.viewOnly && !viewOnly;
    cg.current?.set({
      fen, orientation, turnColor: turn, check: check ? turn : false,
      lastMove: lastKey ? [lastKey.slice(0, 2) as Key, lastKey.slice(2, 4) as Key] : undefined,
      viewOnly,
      movable: {
        free: false, color: movable === "none" ? undefined : movable, dests, showDests: true,
        events: {
          after: (from, to) => {
            if (premove) { cb.current?.(from + to); return setNonce((n) => n + 1); }
            const piece = new Chess(fen).get(from as never);
            if (piece?.type === "p" && (to[1] === "8" || to[1] === "1")) return setPromo({ from, to, color: piece.color === "w" ? "white" : "black" });
            cb.current?.(from + to);
            // If the parent did not accept the move, this puts the piece back.
            setNonce((n) => n + 1);
          },
        },
      },
      highlight: { lastMove: true, check: true, custom },
    });
    // Chessground only attaches its mouse handlers while drawing a board that is not view-only.
    if (unlocked) cg.current?.redrawAll();
    // `nonce` forces a resync after every attempted move.
  }, [fen, orientation, movable, premove, turn, dests, check, lastKey, marksKey, nonce]);

  // Only the square colours change here: a full `set` would interrupt a piece being dragged.
  useEffect(() => {
    const api = cg.current;
    if (!api) return;
    const custom = new Map(squares.current);
    for (const x of draw.own) if (!x.to) custom.set(x.from as Key, `sq-own-${x.ink}`);
    api.state.highlight.custom = custom;
    api.state.dom.redraw();
  }, [draw.own]);

  const pos = (sq: string) => {
    const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
    return { left: (orientation === "white" ? f : 7 - f) * 12.5, top: (orientation === "white" ? 7 - r : r) * 12.5 };
  };
  const css = useMemo(() => {
    const map = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };
    return Object.entries(map).flatMap(([n, l]) => (["white", "black"] as const).map((c) => `.shushi-board piece.${n}.${c}{background-image:url(/pieces/${pieces}/${c[0]}${l}.svg)}`)).join("");
  }, [pieces]);

  return (
    <div className={cn("relative", className)}>
      <style>{css}</style>
      <div className="shushi-board" data-fen={fen} {...(drawable ? draw.handlers : {})}>
        <div ref={el} className="cg-wrap" />
        <Drawings orientation={orientation} own={draw.own} given={arrows ?? []} />
      </div>
      {badge && (
        <div className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(badge.square).left + 11.6}%`, top: `${pos(badge.square).top + 1.4}%` }}>{badge.node}</div>
      )}
      {promo && (
        <div className="absolute inset-0 z-20 rounded-[10px] bg-black/45 grid place-items-center" onClick={() => { setPromo(null); setNonce((n) => n + 1); }}>
          <div role="dialog" aria-label="Choose promotion" className="flex gap-2 rounded-3xl bg-raised p-3 shadow-lift">
            {PROMO.map((p) => (
              <button key={p} type="button" aria-label={NAMES[p]} className="size-16 rounded-2xl hover:bg-accent-soft"
                onClick={(e) => { e.stopPropagation(); setPromo(null); cb.current?.(promo.from + promo.to + p); setNonce((n) => n + 1); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="" src={`/pieces/${pieces}/${promo.color[0]}${p.toUpperCase()}.svg`} className="size-full" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
