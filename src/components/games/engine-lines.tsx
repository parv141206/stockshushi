"use client";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Segmented, Spinner } from "@/components/ui";
import { formatScore } from "@/lib/chess/score";
import { useEngineChoice } from "@/lib/engine/choice";
import type { EngineLine } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { playUci } from "./judge";
import type { Live } from "./use-live-eval";

const CHOICES = ["0", "1", "3", "5"] as const;

/** The engine's best moves for the position on the board, each with the line behind it. Any move can be clicked to play up to it. */
export function EngineLines({ fen, live, count, onCount, note, onPlay, onHover }: {
  fen: string; live: Live; count: number; onCount: (n: number) => void;
  /** Shown in place of the lines, when they are off for a reason. */
  note: string | null;
  onPlay: (uci: string[]) => void; onHover: (uci: string | null) => void;
}) {
  const lines = live.result?.lines ?? [];
  const full = useEngineChoice((s) => s.kind === "full");
  // The row stays under the mouse while the engine reorders its lines, so the arrow follows the row, not the move.
  const [row, setRow] = useState<number | null>(null);
  const hovered = row === null ? null : (lines[row]?.pv[0] ?? null);
  useEffect(() => { onHover(hovered); }, [hovered, onHover]);
  return (
    <section aria-label="Engine lines" className="shrink-0 border-b border-line px-2 py-1.5">
      <div className="flex items-center gap-2 px-1.5 text-xs text-ink2">
        <span className="font-semibold text-ink">Stockfish{full && " full"}</span>
        <span className="tabular-nums">{!note && count > 0 && live.result && lines.length > 0 ? `depth ${live.result.depth}` : ""}</span>
        <Segmented label="Engine lines" className="ml-auto p-0.5 rounded-xl [&>button]:h-6 [&>button]:px-2 [&>button]:text-xs [&>button]:rounded-lg" value={String(count) as (typeof CHOICES)[number]} onChange={(v) => onCount(Number(v))}
          options={CHOICES.map((v) => ({ value: v, label: v === "0" ? "Off" : v === "1" ? "1 line" : v }))} />
      </div>
      {count > 0 && (
        <div className="mt-1" style={{ minHeight: count * 28 }} onMouseLeave={() => setRow(null)}>
          {note || live.error || !lines.length
            ? <p className="flex items-center justify-center gap-2 text-sm text-ink2 text-center" style={{ minHeight: count * 28 }}>{note ?? (live.error ? `The engine is not answering. ${live.error}` : live.result ? "The game is over here." : <><Spinner label="Stockfish is thinking" />Thinking</>)}</p>
            : lines.map((l, i) => <Line key={l.multipv} fen={fen} line={l} onPlay={onPlay} onEnter={() => setRow(i)} />)}
        </div>
      )}
    </section>
  );
}

function Line({ fen, line, onPlay, onEnter }: { fen: string; line: EngineLine; onPlay: (uci: string[]) => void; onEnter: () => void }) {
  const [open, setOpen] = useState(false);
  const moves = useMemo(() => {
    const out: { no: string; san: string }[] = [];
    let at = fen;
    for (const uci of line.pv.slice(0, 16)) {
      const m = playUci(at, uci);
      if (!m) break;
      const [, turn, , , , no] = at.split(" ");
      out.push({ no: turn === "w" ? `${no}.` : out.length ? "" : `${no}...`, san: m.san });
      at = m.fen;
    }
    return out;
  }, [fen, line.pv]);
  const score = formatScore(line);
  const white = !score.startsWith("-");
  return (
    <div className="flex items-start gap-2 rounded-lg px-1.5 hover:bg-accent-soft" onMouseEnter={onEnter}>
      <span title="Above zero is good for White" className={cn("mt-1 w-12 h-5 shrink-0 grid place-items-center rounded-md border border-line text-xs font-bold tabular-nums", white ? "bg-[#fbf8f2] text-[#3a3532]" : "bg-[#3a3532] text-[#fbf8f2]")}>{score}</span>
      <p className={cn("min-w-0 flex-1 text-sm leading-7", !open && "h-7 overflow-hidden whitespace-nowrap text-ellipsis")}>
        {moves.map((m, i) => (
          <span key={i}>{m.no && <span className="text-ink3 tabular-nums">{m.no} </span>}
            <button type="button" onClick={() => onPlay(line.pv.slice(0, i + 1))} className={cn("rounded px-0.5 hover:underline", i === 0 ? "font-bold text-ink" : "text-ink2")}>{m.san}</button>{" "}
          </span>
        ))}
      </p>
      <button type="button" aria-label={open ? "Show less of this line" : "Show the whole line"} aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 size-5 shrink-0 grid place-items-center rounded text-ink3 hover:text-ink"><ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} /></button>
    </div>
  );
}
