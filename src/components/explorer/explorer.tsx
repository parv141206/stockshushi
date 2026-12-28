"use client";
import { keepPreviousData } from "@tanstack/react-query";
import { Chess, DEFAULT_POSITION, validateFen } from "chess.js";
import { ChevronLeft, ChevronRight, ClipboardPaste, FlipVertical2, RotateCcw, Swords } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Board } from "@/components/board/board";
import { EvalBar } from "@/components/board/eval-bar";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, inputClass, LinkButton, Segmented, Spinner } from "@/components/ui";
import { formatScore } from "@/lib/chess/score";
import type { Color, EngineResult } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { analyse } from "@/lib/engine";
import { lichessBand } from "@/lib/settings";
import { playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";

const BANDS = ["1000", "1200", "1400", "1600", "1800", "2000"] as const;
type Band = (typeof BANDS)[number];
const uciMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

interface Step { uci: string; san: string; fen: string }
/** Legal part of a line; anything after the first illegal move is dropped. */
function replay(start: string, moves: string[]): Step[] {
  const c = new Chess(start);
  const out: Step[] = [];
  for (const uci of moves) {
    try { out.push({ uci, san: c.move(uciMove(uci)).san, fen: c.fen() }); } catch { break; }
  }
  return out;
}

export function Explorer({ moves, fen }: { moves: string[]; fen?: string }) {
  const [start, setStart] = useState(() => (fen && validateFen(fen).ok ? fen : DEFAULT_POSITION));
  const [line, setLine] = useState(() => replay(start, moves));
  const [ply, setPly] = useState(line.length);
  const [side, setSide] = useState<Color>("white");
  const elo = useSettings((s) => s.elo);
  const [band, setBand] = useState<Band>(() => String(lichessBand(elo)) as Band);
  const [hover, setHover] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);

  const here = line[ply - 1]?.fen ?? start;
  const turn = here.split(" ")[1];
  const standard = start === DEFAULT_POSITION;
  const played = line.slice(0, ply).map((s) => s.uci);

  const book = api.book.moves.useQuery({ fen: here, band: Number(band) }, { placeholderData: keepPreviousData, staleTime: Infinity });
  const lineName = api.book.lineName.useQuery({ moves: played }, { enabled: standard, placeholderData: keepPreviousData, staleTime: Infinity });
  const posName = api.book.name.useQuery({ fen: here }, { enabled: !standard, staleTime: Infinity });
  const name = standard ? (ply ? lineName.data : null) : posName.data;
  const engine = useEngine(here);

  const playedKey = played.join(",");
  useEffect(() => {
    const q = new URLSearchParams();
    if (!standard) q.set("fen", start);
    const query = [q.toString(), playedKey && `moves=${playedKey}`].filter(Boolean).join("&");
    window.history.replaceState(null, "", query ? `/explorer?${query}` : "/explorer");
  }, [start, standard, playedKey]);

  const playUci = (uci: string) => {
    setHover(null);
    // Following the line already on the board keeps the moves after it.
    if (line[ply]?.uci === uci) { playMove(line[ply]!.san); return setPly(ply + 1); }
    const [step] = replay(here, [uci]);
    if (!step) return;
    playMove(step.san);
    setLine([...line.slice(0, ply), step]);
    setPly(ply + 1);
  };
  const go = (to: number | ((ply: number) => number)) => { setHover(null); setPly((now) => Math.max(0, Math.min(line.length, typeof to === "number" ? to : to(now)))); };
  const reset = (f: string) => { setStart(f); setLine([]); setPly(0); setPasting(false); setHover(null); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, [role=dialog], [role=radiogroup]")) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
      if (step) { e.preventDefault(); go((now) => now + step); }
      if (e.key === "f") setSide((s) => (s === "white" ? "black" : "white"));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const best = engine.result?.lines[0] ?? null;
  const over = useMemo(() => {
    const c = new Chess(here);
    return c.isCheckmate() ? `Checkmate. ${turn === "w" ? "Black" : "White"} wins.` : c.isStalemate() ? "Stalemate. It is a draw." : c.isInsufficientMaterial() ? "Not enough pieces left to win. It is a draw." : null;
  }, [here, turn]);
  const score = best ?? (over?.startsWith("Checkmate") ? { cp: null, mate: turn === "w" ? -1 : 1 } : null);
  const total = book.data?.total ?? 0;
  const firstNo = Number(start.split(" ")[5]) || 1;
  const blackStarts = start.split(" ")[1] === "b" ? 1 : 0;

  return (
    <div className="h-full min-h-[560px] flex justify-center gap-6 p-6">
      <div className="min-w-0 flex-1 flex justify-end items-start">
        <div className="w-[calc(round(down,min(100%_-_38px,100vh_-_48px),8px)_+_38px)] flex gap-2.5">
          <EvalBar score={score} orientation={side} />
          <Board className="flex-1 min-w-0" fen={here} orientation={side} movable="both" onMove={playUci} lastMove={line[ply - 1]?.uci}
            arrows={hover ? [{ from: hover.slice(0, 2), to: hover.slice(2, 4), color: "blue" }] : []} />
        </div>
      </div>

      <div className="w-[400px] 2xl:w-[460px] shrink-0 flex flex-col gap-3 min-h-0">
        <header className="min-h-12">
          <h1 className="text-xl font-black leading-tight line-clamp-2">{name?.name ?? (standard && !ply ? "Explorer" : "Unnamed position")}</h1>
          <p className="text-sm text-ink2 mt-0.5 truncate">{name ? name.eco : standard && !ply ? "Play any move for either side" : `${turn === "w" ? "White" : "Black"} to move`}</p>
        </header>

        <section aria-label="Engine" className="rounded-2xl border border-line bg-raised shadow-soft px-2 py-1.5 h-[106px] shrink-0">
          {over ? <p className="h-full grid place-items-center text-ink2">{over}</p>
          : engine.failed ? <p className="h-full grid place-items-center text-ink2">Stockfish could not start. Reload to try again.</p>
          : !engine.result?.lines.length ? <p className="h-full flex items-center justify-center gap-3 text-ink2"><Spinner label="Stockfish is thinking" />Stockfish is thinking</p>
          : engine.result.lines.slice(0, 3).map((l) => (
            <button key={l.multipv} type="button" onClick={() => playUci(l.pv[0]!)} onMouseEnter={() => setHover(l.pv[0]!)} onMouseLeave={() => setHover(null)} className="w-full h-[30px] px-2 flex items-center gap-3 rounded-lg text-left hover:bg-accent-soft">
              <span className="w-11 shrink-0 font-bold tabular-nums text-sm">{formatScore(l)}</span>
              <span className="truncate text-sm text-ink2">{pvText(here, l.pv)}</span>
              {l.multipv === 1 && <span className="ml-auto shrink-0 text-xs text-ink3 tabular-nums">depth {l.depth}</span>}
            </button>
          ))}
        </section>

        <section aria-label="Played moves" className="flex-1 min-h-0 flex flex-col rounded-2xl border border-line bg-raised shadow-soft overflow-hidden">
          <div className="shrink-0 px-3 pt-3 pb-2 border-b border-line">
            <div className="flex items-baseline justify-between text-xs text-ink3 mb-2 px-1"><span className="font-semibold">Played at this Lichess rating</span><span className="tabular-nums">{total ? `${total.toLocaleString("en-US")} games` : ""}</span></div>
            <Segmented label="Lichess rating" value={band} onChange={setBand} options={BANDS.map((b) => ({ value: b, label: b === "2000" ? "2000+" : b }))} className="w-full justify-between [&>button]:flex-1 [&>button]:px-0" />
          </div>
          <div className={cn("flex-1 min-h-0 overflow-y-auto p-2 transition-opacity", book.isPlaceholderData && "opacity-60")}>
            {book.isPending ? <div className="h-full grid place-items-center"><Spinner label="Opening the book" /></div>
            : book.isError ? <div className="h-full grid place-items-center text-center text-ink2"><div>The book did not open.<Button size="sm" variant="secondary" className="mt-3 mx-auto flex" onClick={() => void book.refetch()}>Try again</Button></div></div>
            : !total ? <ShushiSays mood="think" size={56} className="p-2">{standard && !ply ? <>The book is empty. Run <code>pnpm run setup</code> to fill it with real games.</> : "Hardly anyone gets here. Trust Stockfish from now on."}</ShushiSays>
            : book.data.moves.map((m) => (
              <button key={m.uci} type="button" onClick={() => playUci(m.uci)} onMouseEnter={() => setHover(m.uci)} onMouseLeave={() => setHover(null)}
                aria-label={`${m.san}, played ${pct(m.share)}, White wins ${pct(m.white / m.total)}, draws ${pct(m.draws / m.total)}, Black wins ${pct(m.black / m.total)}`}
                className="w-full h-9 px-2 flex items-center gap-3 rounded-xl hover:bg-accent-soft text-sm">
                <span className="w-12 shrink-0 text-left font-bold">{m.san}</span>
                <span className="w-[104px] shrink-0 flex items-center gap-2"><span className="flex-1 h-2 rounded-full bg-line overflow-hidden"><span className="block h-full rounded-full bg-accent" style={{ width: `${m.share * 100}%` }} /></span><span className="w-9 text-right tabular-nums text-ink2">{pct(m.share)}</span></span>
                <ResultBar white={m.white / m.total} draws={m.draws / m.total} black={m.black / m.total} />
              </button>
            ))}
          </div>
        </section>

        <div className="shrink-0 h-[60px] overflow-y-auto rounded-2xl border border-line bg-panel px-3 py-1.5 text-sm leading-6" aria-label="Moves">
          {!line.length && <span className="text-ink3">Your moves show up here. Arrow keys step back and forth.</span>}
          {line.map((s, i) => {
            const k = i + blackStarts;
            return (
              <span key={i}>
                {(k % 2 === 0 || i === 0) && <span className="text-ink3 tabular-nums">{firstNo + Math.floor(k / 2)}{k % 2 ? "..." : "."} </span>}
                <button type="button" onClick={() => go(i + 1)} className={cn("px-1 rounded-md font-medium", i === ply - 1 ? "bg-accent text-accent-ink" : i >= ply ? "text-ink3 hover:bg-accent-soft" : "hover:bg-accent-soft")}>{s.san}</button>{" "}
              </span>
            );
          })}
        </div>

        {pasting ? <FenForm onDone={reset} onCancel={() => setPasting(false)} /> : (
          <div className="shrink-0 flex items-center gap-1.5 pb-1">
            <Icon label="Back" onClick={() => go(ply - 1)} disabled={!ply}><ChevronLeft className="size-5" /></Icon>
            <Icon label="Forward" onClick={() => go(ply + 1)} disabled={ply === line.length}><ChevronRight className="size-5" /></Icon>
            <Icon label="Flip the board" onClick={() => setSide(side === "white" ? "black" : "white")}><FlipVertical2 className="size-[18px]" /></Icon>
            <Icon label="Start over" onClick={() => reset(DEFAULT_POSITION)} disabled={standard && !line.length}><RotateCcw className="size-[18px]" /></Icon>
            <Icon label="Paste a position (FEN)" onClick={() => setPasting(true)}><ClipboardPaste className="size-[18px]" /></Icon>
            <LinkButton className="ml-auto" href={`/play?fen=${encodeURIComponent(here)}&color=${side}&label=${encodeURIComponent(name?.name ?? "Explorer position")}`}><Swords className="size-4" />Play from here</LinkButton>
          </div>
        )}
      </div>
    </div>
  );
}

const pct = (x: number) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);

function pvText(fen: string, pv: string[]) {
  const [, turn, , , , no] = fen.split(" ");
  const offset = turn === "b" ? 1 : 0;
  return replay(fen, pv.slice(0, 8)).map((s, i) => {
    const k = i + offset;
    return `${k % 2 === 0 ? `${Number(no) + k / 2}. ` : i === 0 ? `${no}... ` : ""}${s.san}`;
  }).join(" ");
}

function useEngine(fen: string) {
  const depth = useSettings((s) => s.engineDepth);
  const [state, setState] = useState<{ fen: string; result: EngineResult | null; failed: boolean }>({ fen, result: null, failed: false });
  useEffect(() => {
    const abort = new AbortController();
    const show = (result: EngineResult) => { if (!abort.signal.aborted) setState({ fen, result, failed: false }); };
    // The short wait keeps the engine from starting on every position while an arrow key is held.
    const t = window.setTimeout(() => {
      analyse(fen, { depth: Math.max(16, depth), movetimeMs: 10_000, multiPv: 3, signal: abort.signal, onUpdate: show }).then(show, () => {
        if (!abort.signal.aborted) setState({ fen, result: null, failed: true });
      });
    }, 120);
    return () => { clearTimeout(t); abort.abort(); };
  }, [fen, depth]);
  // Never show the last position's lines on this one.
  return state.fen === fen ? state : { result: null, failed: false };
}

/** White, draw and black share. The colours are the pieces' own, the same as in the eval bar. */
function ResultBar({ white, draws, black }: { white: number; draws: number; black: number }) {
  const part = (v: number, cls: string) => <span className={cn("h-full grid place-items-center text-[11px] font-semibold tabular-nums overflow-hidden", cls)} style={{ width: `${v * 100}%` }}>{v >= 0.17 ? pct(v) : ""}</span>;
  return (
    <span className="flex-1 h-5 flex rounded-md overflow-hidden border border-line">
      {part(white, "bg-[#fbf8f2] text-[#3a3532]")}{part(draws, "bg-ink3")}{part(black, "bg-[#3a3532] text-[#fbf8f2]")}
    </span>
  );
}

function Icon({ label, ...p }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <Button variant="ghost" className="px-0 w-10" aria-label={label} title={label} {...p} />;
}

function FenForm({ onDone, onCancel }: { onDone: (fen: string) => void; onCancel: () => void }) {
  const [v, setV] = useState("");
  const [bad, setBad] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // People often copy only the first four fields.
    const parts = v.trim().split(/\s+/);
    const fen = [...parts, ...["w", "-", "-", "0", "1"].slice(parts.length - 1)].join(" ");
    try { onDone(new Chess(fen).fen()); } catch { setBad(true); }
  };
  return (
    <form onSubmit={submit} className="shrink-0 flex items-center gap-1.5 pb-1">
      <input autoFocus aria-label="FEN" aria-invalid={bad} placeholder="Paste a FEN" value={v} onChange={(e) => { setV(e.target.value); setBad(false); }} onKeyDown={(e) => e.key === "Escape" && onCancel()} className={cn(inputClass, bad && "border-bad text-bad")} />
      {bad && <span role="alert" className="text-xs text-bad shrink-0">Not a valid position</span>}
      <Button type="submit" size="sm">Set</Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
    </form>
  );
}
