"use client";
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, FlipVertical2, GitFork, ListTree, Maximize, Minus, Plus, Swords, Trash2, Undo2 } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Board } from "@/components/board/board";
import { EvalBar } from "@/components/board/eval-bar";
import { Button, LinkButton, Spinner } from "@/components/ui";
import { addLine, layout, lineMoves, lossOf, newTree, pathOf, removeBranch, ROOT, rootEarlier, setResult, type LineTree } from "@/lib/chess/line-tree";
import { formatScore } from "@/lib/chess/score";
import { pvToSan } from "@/lib/chess/tactics";
import type { Color, Score } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { humanPolicy } from "@/lib/engine";
import { playMove } from "@/lib/sound";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import { EngineLines } from "./engine-lines";
import { useLiveEval } from "./use-live-eval";

const W = 148, H = W + 28, GAP_X = 52, GAP_Y = 18, PAD = 32;
const MIN_ZOOM = 0.25, MAX_ZOOM = 1.6;
/** The first lines are laid out once the engine has looked this deep. */
const SEED_DEPTH = 12;

/** Maps made since the page was loaded, by the position they start from. */
const kept = new Map<string, LineTree>();

const numbered = (fenBefore: string, san: string) => { const [, turn, , , , no] = fenBefore.split(" "); return `${no}${turn === "w" ? "." : "..."} ${san}`; };

/** The lines from one position as a tree of boards, over the whole screen. */
export function LineMap({ start, game: played, ply, branch = [], orientation: facing, onClose, onUse }: {
  /** Where the game began. */
  start: string;
  /** The whole game, `fen` after each move. */
  game: { uci: string; fen: string; score?: Score; depth?: number }[];
  /** Moves of the game before the map starts. */
  ply: number;
  /** My own moves from there, if I had already left the game. */
  branch?: string[];
  orientation: Color;
  onClose: () => void;
  /** Puts a line from the map on the board of the page: moves played after the first `ply` of the game. */
  onUse: (ply: number, ucis: string[]) => void;
}) {
  const [game] = useState(played);
  const fenAt = (p: number) => (p ? game[p - 1]!.fen : start);
  const gameMove = (p: number) => { const m = game[p]!; return { uci: m.uci, score: m.score ? { ...m.score, depth: m.depth ?? 0 } : null }; };
  const [base, setBase] = useState(ply);
  const seeded = useRef(kept.has(fenAt(ply)));
  const [first] = useState(() => {
    const t = addLine(kept.get(fenAt(ply)) ?? newTree(fenAt(ply)), ROOT, game.slice(ply, ply + 6).map((_, i) => gameMove(ply + i)), "game").tree;
    return addLine(t, ROOT, branch.map((uci) => ({ uci })), "mine");
  });
  const [tree, setTree] = useState<LineTree>(first.tree);
  const [picked, setPicked] = useState(first.end);
  /** The position that gets its best replies as soon as the engine has them. */
  const growAt = useRef<string | null>(null);
  const [orientation, setOrientation] = useState(facing);
  const [hover, setHover] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const sel = tree[picked] ? picked : ROOT;
  const node = tree[sel]!;
  const lineCount = useSettings((s) => s.engineLines);
  const elo = useSettings((s) => s.elo);
  const save = useSaveSettings();
  const live = useLiveEval(node.fen, Math.max(3, lineCount));
  const lines = live.result?.lines ?? [];
  const over = live.result !== null && !lines.length;

  useEffect(() => { if (seeded.current) kept.set(tree[ROOT]!.fen, tree); }, [tree]);
  useEffect(() => { setHover(null); setCopied(false); }, [sel]);

  // What the engine finds goes on the map. The first good look at the starting position also lays out its lines.
  useEffect(() => {
    const r = live.result;
    if (!r) return;
    const seed = !seeded.current && sel === ROOT && r.depth >= SEED_DEPTH;
    if (seed) seeded.current = true;
    const follow = growAt.current === r.fen && r.depth >= SEED_DEPTH;
    if (follow) growAt.current = null;
    setTree((t) => {
      let out = setResult(t, sel, r);
      if (follow) for (const l of r.lines.slice(0, 3)) out = addLine(out, sel, lineMoves(l, 1), "engine").tree;
      if (seed) for (const l of r.lines.slice(0, 3)) out = addLine(out, ROOT, lineMoves(l, 4), "engine").tree;
      return out;
    });
  }, [live.result, sel]);

  /** I have moved the map myself. */
  const moved = useRef(false);
  /** What people of my level play here. */
  const [people, setPeople] = useState<{ fen: string; moves: { uci: string; san: string; p: number }[] | null } | null>(null);
  useEffect(() => {
    if (over) return;
    let gone = false;
    const t = setTimeout(() => {
      humanPolicy(node.fen, { elo }).then((ms) => { if (!gone) setPeople({ fen: node.fen, moves: ms.slice(0, 4).filter((m) => m.p >= 0.03).map((m) => ({ ...m, san: pvToSan(node.fen, [m.uci])[0] ?? m.uci })) }); })
        .catch(() => { if (!gone) setPeople({ fen: node.fen, moves: null }); });
    }, 300);
    return () => { gone = true; clearTimeout(t); };
  }, [node.fen, elo, over]);
  const human = people?.fen === node.fen ? people : null;

  /* ---------- Changing the map ---------- */
  const pick = useCallback((key: string) => setPicked(key), []);
  const playMoves = (ucis: string[]) => {
    const line = lines.find((l) => ucis.every((u, i) => l.pv[i] === u));
    const r = addLine(tree, sel, line ? lineMoves(line, ucis.length) : ucis.map((uci) => ({ uci })), line && ucis.length > 1 ? "engine" : "mine");
    if (r.end === sel) return;
    playMove(r.tree[r.end]!.san);
    setTree(r.tree);
    setPicked(r.end);
  };
  const grow = useCallback((plies: number) => {
    const found = live.result?.lines.slice(0, 3) ?? [];
    setTree((t) => found.reduce((acc, l) => addLine(acc, sel, lineMoves(l, plies), "engine").tree, t));
  }, [live.result, sel]);
  const drop = useCallback(() => {
    if (node.parent === null) return;
    setPicked(node.parent);
    setTree((t) => removeBranch(t, node.key));
  }, [node.key, node.parent]);

  /* ---------- Walking through the game ---------- */
  const path = pathOf(sel);
  const off = path.findIndex((uci, i) => game[base + i]?.uci !== uci);
  /** Moves of the picked line that were really played. */
  const shared = off < 0 ? path.length : off;
  const onGame = off < 0;
  const now = base + shared;
  const walk = (d: 1 | -1) => {
    if (d === 1 ? now >= game.length : now === 0) return;
    moved.current = true; // follow the picked board instead of shrinking to fit everything
    growAt.current = fenAt(now + d);
    if (d === 1) {
      const r = addLine(tree, sel, [gameMove(now)], "game");
      playMove(r.tree[r.end]!.san);
      setTree(r.tree);
      setPicked(r.end);
    } else if (node.parent !== null) setPicked(node.parent);
    else {
      // Already at the start of the map, so the map itself starts a move earlier.
      setTree(rootEarlier(tree, fenAt(base - 1), game[base - 1]!.uci));
      setBase(base - 1);
    }
  };
  const backToGame = () => { moved.current = true; setPicked(path.slice(0, shared).join(" ")); };
  const gameKeys = new Set([ROOT]);
  for (let k = ROOT, i = base; game[i]; i++) { k = k ? `${k} ${game[i]!.uci}` : game[i]!.uci; if (!tree[k]) break; gameKeys.add(k); }

  /* ---------- Looking around ---------- */
  const { at, cols, rows } = useMemo(() => layout(tree), [tree]);
  const width = cols * (W + GAP_X) - GAP_X + PAD * 2, height = rows * (H + GAP_Y) - GAP_Y + PAD * 2;
  const xy = (key: string) => ({ x: PAD + at[key]!.col * (W + GAP_X), y: PAD + at[key]!.row * (H + GAP_Y) });
  const canvas = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState({ x: 0, y: 0, k: 1 });
  const zoom = useCallback((by: number, cx?: number, cy?: number) => {
    const box = canvas.current!.getBoundingClientRect();
    const px = cx === undefined ? box.width / 2 : cx - box.left, py = cy === undefined ? box.height / 2 : cy - box.top;
    moved.current = true;
    setCam((c) => { const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.k * by)); return { k, x: px - ((px - c.x) * k) / c.k, y: py - ((py - c.y) * k) / c.k }; });
  }, []);
  const fit = useCallback(() => {
    const box = canvas.current!.getBoundingClientRect();
    const k = Math.max(MIN_ZOOM, Math.min(1.1, box.width / width, box.height / height));
    setCam({ k, x: Math.max(0, (box.width - width * k) / 2), y: (box.height - height * k) / 2 });
  }, [width, height]);
  // Everything stays in view until I move the map myself. After that only the picked board is kept in view.
  useLayoutEffect(() => { if (!moved.current) fit(); }, [fit]);
  const spot = xy(sel);
  useLayoutEffect(() => {
    if (!moved.current) return;
    const box = canvas.current!.getBoundingClientRect();
    setCam((c) => {
      // With room for the replies to the right and below.
      const into = (p: number, size: number, room: number) => (p < 16 ? 16 - p : p + size > room - 16 ? Math.max(16 - p, room - 16 - p - size) : 0);
      const dx = into(c.x + spot.x * c.k, (W * 2 + GAP_X) * c.k, box.width), dy = into(c.y + spot.y * c.k, (H * 3 + GAP_Y * 2) * c.k, box.height);
      return dx || dy ? { ...c, x: c.x + dx, y: c.y + dy } : c;
    });
  }, [sel, spot.x, spot.y]);
  useEffect(() => {
    const el = canvas.current!;
    // Not React's onWheel: that one cannot stop the browser from zooming the page.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) return zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.008), e.clientX, e.clientY);
      moved.current = true;
      setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      // The page below listens on the window too, and must not move while the map is open.
      e.stopImmediatePropagation();
      const sibling = (d: 1 | -1) => {
        // The nearest board above or below in the same column, also when it belongs to another branch.
        const here = at[sel]!;
        const all = Object.keys(at).filter((k) => at[k]!.col === here.col && (at[k]!.row - here.row) * d > 0).sort((a, b) => (at[a]!.row - at[b]!.row) * d);
        if (all[0]) setPicked(all[0]);
      };
      const act: Record<string, (() => void) | undefined> = {
        Escape: onClose, ArrowLeft: () => (onGame ? walk(-1) : node.parent !== null && setPicked(node.parent)), ArrowRight: () => (onGame && now < game.length ? walk(1) : node.kids[0] !== undefined && setPicked(node.kids[0])),
        ArrowUp: () => sibling(-1), ArrowDown: () => sibling(1), Home: () => setPicked(ROOT), Delete: drop,
        Enter: t.closest("button,a") && !t.closest("[data-card]") ? undefined : () => grow(1),
        f: () => setOrientation((o) => (o === "white" ? "black" : "white")), "+": () => zoom(1.2), "=": () => zoom(1.2), "-": () => zoom(1 / 1.2), "0": () => { moved.current = false; fit(); },
      };
      const f = act[e.key];
      if (f) { e.preventDefault(); f(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => dialog.current?.focus(), []);

  const sans = useMemo(() => {
    const out: { key: string; text: string }[] = [];
    let k = ROOT;
    for (const uci of pathOf(sel)) {
      const before = tree[k]!.fen;
      k = k ? `${k} ${uci}` : uci;
      out.push({ key: k, text: !out.length || before.split(" ")[1] === "w" ? numbered(before, tree[k]!.san) : tree[k]!.san });
    }
    return out;
  }, [tree, sel]);
  const copy = () => void navigator.clipboard.writeText(sans.length ? sans.map((s) => s.text).join(" ") : node.fen).then(() => setCopied(true)).catch(() => undefined);
  const turn = node.fen.split(" ")[1] === "w" ? "White" : "Black";

  return createPortal(
    <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Line map" className="fixed inset-0 z-40 bg-bg flex focus:outline-none">
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 shrink-0 px-4 flex items-center gap-3 border-b border-line bg-panel">
          <Button variant="ghost" size="sm" onClick={onClose} title="Escape"><ArrowLeft className="size-4" />Back</Button>
          <h1 className="font-black text-lg">Line map</h1>
          <span className="text-sm text-ink2 tabular-nums">{Object.keys(tree).length} positions</span>
          <div className="ml-auto flex items-center gap-4 text-xs font-semibold text-ink2">
            <Key className="bg-good">Holds</Key><Key className="bg-warn">Slips</Key><Key className="bg-bad">Loses ground</Key><Key className="rounded-[3px] border-2 border-accent">Your game</Key>
          </div>
        </header>
        <div ref={canvas} aria-label="Map" className="relative flex-1 min-h-0 overflow-hidden cursor-grab active:cursor-grabbing touch-none select-none"
          onPointerDown={(e) => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, on: false }; }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x, dy = e.clientY - d.y;
            // A few pixels of shake is still a click on a board.
            if (!d.on && Math.hypot(dx, dy) < 5) return;
            if (!d.on) e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, on: true };
            moved.current = true;
            setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
          }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <div className="absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }}>
            <svg aria-hidden width={width} height={height} className="absolute inset-0 pointer-events-none">
              {Object.values(tree).map((n) => {
                if (n.parent === null) return null;
                const a = xy(n.parent), b = xy(n.key), y1 = a.y + H / 2, y2 = b.y + H / 2, mid = a.x + W + GAP_X / 2;
                const on = sel === n.key || sel.startsWith(`${n.key} `);
                return <path key={n.key} d={`M${a.x + W} ${y1} C${mid} ${y1} ${mid} ${y2} ${b.x} ${y2}`} fill="none" stroke={on ? "var(--accent)" : "var(--ink3)"} strokeWidth={on ? 4 : 2} opacity={on ? 1 : 0.55} />;
              })}
            </svg>
            {Object.values(tree).map((n) => {
              const p = xy(n.key);
              return <Card key={n.key} id={n.key} x={p.x} y={p.y} fen={n.fen} uci={n.uci} text={n.parent === null ? "Start" : numbered(tree[n.parent]!.fen, n.san)} score={n.score ? formatScore(n.score) : null}
                tone={toneOf(lossOf(tree, n.key))} game={gameKeys.has(n.key)} on={n.key === sel} orientation={orientation} onPick={pick} />;
            })}
          </div>
          <div className="absolute left-4 bottom-4 flex gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
            <Button variant="secondary" className="size-10 px-0" aria-label="Zoom out" title="-" onClick={() => zoom(1 / 1.2)}><Minus className="size-4" /></Button>
            <Button variant="secondary" className="size-10 px-0" aria-label="Zoom in" title="+" onClick={() => zoom(1.2)}><Plus className="size-4" /></Button>
            <Button variant="secondary" className="size-10 px-0" aria-label="Show everything" title="0" onClick={() => { moved.current = false; fit(); }}><Maximize className="size-4" /></Button>
            <Button variant="secondary" className="size-10 px-0" aria-label="Flip the boards" title="F" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}><FlipVertical2 className="size-4" /></Button>
          </div>
          {!seeded.current && !over && <p className="absolute left-1/2 -translate-x-1/2 bottom-5 flex items-center gap-2 rounded-full bg-raised border border-line shadow-soft px-4 h-9 text-sm text-ink2">{live.error ? `The engine is not answering. ${live.error}` : <><Spinner label="Finding lines" />Finding the main lines</>}</p>}
        </div>
      </div>

      <aside aria-label="Picked position" className="w-[400px] shrink-0 border-l border-line bg-panel flex flex-col gap-3 p-4 overflow-y-auto">
        <div className="shrink-0 min-h-6 text-sm leading-6">
          {sans.length ? sans.map((s) => <button key={s.key} type="button" onClick={() => setPicked(s.key)} className={cn("mr-1 rounded-md px-1 hover:bg-accent-soft", s.key === sel && "bg-accent-soft font-bold")}>{s.text}</button>) : <span className="font-bold">Starting point. {turn} to move.</span>}
        </div>
        <div className="shrink-0 flex gap-2">
          <EvalBar score={node.score} orientation={orientation} />
          <Board className="flex-1 min-w-0" fen={node.fen} orientation={orientation} movable="both" lastMove={node.uci || null} onMove={(uci) => playMoves([uci])}
            arrows={hover ? [{ from: hover.slice(0, 2), to: hover.slice(2, 4), color: "blue" }] : []} />
        </div>
        {game.length > 0 && (
          <div className="shrink-0 flex items-center gap-2">
            {onGame ? <>
              <Button size="sm" variant="secondary" className="flex-1" disabled={now === 0} title="Left arrow" onClick={() => walk(-1)}><ChevronLeft className="size-4" />Back</Button>
              <span title="Moves of the game, both sides" className="w-14 text-center text-xs text-ink2 tabular-nums">{now} / {game.length}</span>
              <Button size="sm" className="flex-1" disabled={now >= game.length} title="Right arrow" onClick={() => walk(1)}>Next<ChevronRight className="size-4" /></Button>
            </> : <Button size="sm" className="flex-1" onClick={backToGame}><Undo2 className="size-4" />Back to the game</Button>}
          </div>
        )}
        <div className="shrink-0 flex gap-2">
          <Button size="sm" variant="secondary" className="flex-1" disabled={!lines.length} title="Enter" onClick={() => grow(1)}><GitFork className="size-4" />Best 3 replies</Button>
          <Button size="sm" variant="secondary" className="flex-1" disabled={!lines.length} onClick={() => grow(6)}><ListTree className="size-4" />3 full lines</Button>
          <Button size="sm" variant="ghost" className="px-2" disabled={sel === ROOT} aria-label="Remove this branch" title="Delete" onClick={drop}><Trash2 className="size-4" /></Button>
        </div>
        <div className="shrink-0 rounded-2xl border border-line bg-raised overflow-hidden [&>section]:border-b-0">
          <EngineLines fen={node.fen} live={live} count={lineCount} onCount={(engineLines) => save({ engineLines })} note={null} onPlay={playMoves} onHover={setHover} />
        </div>
        {!over && (
          <section aria-label="What people play" className="shrink-0 rounded-2xl border border-line bg-raised px-3 py-2">
            <h2 className="text-xs font-semibold text-ink">Likely from a {elo} player</h2>
            <div className="mt-1.5 min-h-8 flex flex-wrap gap-1.5 text-sm">
              {!human ? <span className="text-ink2">Thinking like a person...</span> : !human.moves ? <span className="text-ink2">Maia could not load.</span>
                : human.moves.map((m) => <button key={m.uci} type="button" onClick={() => playMoves([m.uci])} onMouseEnter={() => setHover(m.uci)} onMouseLeave={() => setHover(null)} className="h-8 rounded-xl border border-line px-2.5 hover:bg-accent-soft"><b>{m.san}</b> <span className="text-ink2 tabular-nums">{Math.round(m.p * 100)}%</span></button>)}
            </div>
          </section>
        )}
        <div className="shrink-0 mt-auto flex items-center gap-1.5">
          <Button size="sm" variant="secondary" className="flex-1" disabled={!path.length} onClick={() => onUse(base, path)}>Open on main board</Button>
          {!over && <LinkButton size="sm" variant="ghost" href={`/play?fen=${encodeURIComponent(node.fen)}&color=${orientation}&label=${encodeURIComponent("From the line map")}`}><Swords className="size-4" />Play it</LinkButton>}
          <Button size="sm" variant="ghost" onClick={copy} title={sans.length ? "Copy the moves" : "Copy the position (FEN)"}><Copy className="size-4" />{copied ? "Copied" : "Copy"}</Button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

type Tone = "good" | "warn" | "bad" | null;
/** The same limits as the move labels: up to 5 win% is a good move, up to 10 an inaccuracy. */
const toneOf = (loss: number | null): Tone => (loss === null ? null : loss <= 5 ? "good" : loss <= 10 ? "warn" : "bad");
const DOT = { good: "bg-good", warn: "bg-warn", bad: "bg-bad" };

const Key = ({ className, children }: { className: string; children: React.ReactNode }) => <span className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", className)} />{children}</span>;

const Card = memo(function Card({ id, x, y, fen, uci, text, score, tone, game, on, orientation, onPick }: {
  id: string; x: number; y: number; fen: string; uci: string; text: string; score: string | null; tone: Tone; game: boolean; on: boolean; orientation: Color; onPick: (id: string) => void;
}) {
  return (
    <button type="button" data-card={id || "start"} aria-pressed={on} aria-label={`${text}${score ? `, ${score}` : ""}`} onClick={() => onPick(id)}
      className={cn("absolute rounded-xl overflow-hidden bg-raised text-left shadow-soft outline outline-offset-0", on ? "outline-4 outline-accent" : game ? "outline-2 outline-accent" : "outline-1 outline-line hover:outline-2 hover:outline-ink3")} style={{ left: x, top: y, width: W, height: H }}>
      <Thumb fen={fen} uci={uci} orientation={orientation} />
      <span className="h-7 px-2 flex items-center gap-1.5 text-xs font-bold">
        {tone && <span className={cn("size-2.5 shrink-0 rounded-full", DOT[tone])} />}<span className="truncate">{text}</span><span className="ml-auto text-ink2 tabular-nums">{score ?? "..."}</span>
      </span>
    </button>
  );
});

/** A still picture of a position. A full board per card would be far too heavy for a big map. */
const Thumb = memo(function Thumb({ fen, uci, orientation }: { fen: string; uci: string; orientation: Color }) {
  const set = useSettings((s) => s.pieces);
  const flip = orientation === "black";
  const spot = (file: number, row: number) => ({ x: flip ? 7 - file : file, y: flip ? 7 - row : row });
  const men: { p: string; x: number; y: number }[] = [];
  fen.split(" ")[0]!.split("/").forEach((r, row) => {
    let file = 0;
    for (const c of r) { if (c >= "1" && c <= "8") file += Number(c); else men.push({ p: `${c < "a" ? "w" : "b"}${c.toUpperCase()}`, ...spot(file++, row) }); }
  });
  return (
    <svg aria-hidden viewBox="0 0 8 8" width={W} height={W} className="block">
      <rect width={8} height={8} fill="var(--board-light)" />
      <path fill="var(--board-dark)" d={Array.from({ length: 32 }, (_, i) => { const y = i >> 2; return `M${(i % 4) * 2 + ((y + 1) % 2)} ${y}h1v1h-1z`; }).join("")} />
      {uci && [uci.slice(0, 2), uci.slice(2, 4)].map((s) => <rect key={s} {...spot(s.charCodeAt(0) - 97, 8 - Number(s[1]))} width={1} height={1} fill="#ffd54a" opacity={0.5} />)}
      {men.map((m) => <image key={`${m.x}${m.y}`} href={`/pieces/${set}/${m.p}.svg`} x={m.x} y={m.y} width={1} height={1} />)}
    </svg>
  );
});
