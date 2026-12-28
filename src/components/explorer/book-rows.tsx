"use client";
import { cn } from "@/lib/cn";
import type { BookMove } from "@/server/book";

const pct = (x: number) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);

/** What people play in a position and how it goes. `played` marks the move of the game being looked at. */
export function BookRows({ moves, played, onPlay, onHover }: { moves: BookMove[]; played?: string; onPlay: (uci: string) => void; onHover: (uci: string | null) => void }) {
  return moves.map((m) => (
    <button key={m.uci} type="button" onClick={() => onPlay(m.uci)} onMouseEnter={() => onHover(m.uci)} onMouseLeave={() => onHover(null)}
      aria-label={`${m.san}, played ${pct(m.share)}, White wins ${pct(m.white / m.total)}, draws ${pct(m.draws / m.total)}, Black wins ${pct(m.black / m.total)}`}
      className={cn("w-full h-9 px-2 flex items-center gap-3 rounded-xl hover:bg-accent-soft text-sm", m.uci === played && "bg-accent-soft")}>
      <span className="w-12 shrink-0 text-left font-bold">{m.san}</span>
      <span className="w-[104px] shrink-0 flex items-center gap-2"><span className="flex-1 h-2 rounded-full bg-line overflow-hidden"><span className="block h-full rounded-full bg-accent" style={{ width: `${m.share * 100}%` }} /></span><span className="w-9 text-right tabular-nums text-ink2">{pct(m.share)}</span></span>
      <ResultBar white={m.white / m.total} draws={m.draws / m.total} black={m.black / m.total} />
    </button>
  ));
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
