"use client";
import { Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Board } from "@/components/board/board";
import { ShushiSays } from "@/components/mascot/shushi";
import { Range } from "@/components/settings/range";
import { Button, Card, Segmented } from "@/components/ui";
import type { Color } from "@/lib/chess/types";
import { humanMove } from "@/lib/engine";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { fenProblem, MAX_ELO, MIN_ELO, newGame, START, type GameState } from "./game";

const PREFS = "stockshushi.play.prefs";
type Side = Color | "random";

export function PlaySetup({ fen, color, label, unfinished, onStart }: { fen?: string; color?: Color; label?: string; unfinished: GameState | null; onStart: (g: GameState) => void }) {
  const mine = useSettings((s) => s.elo);
  const [elo, setElo] = useState(() => Math.round(Math.min(MAX_ELO, Math.max(MIN_ELO, mine)) / 50) * 50);
  const [side, setSide] = useState<Side>(color ?? "random");
  const [coach, setCoach] = useState(true);
  const problem = fen ? fenProblem(fen) : null;
  const [start, setStart] = useState({ fen: fen && !problem ? fen : START, label: fen && !problem ? label ?? "Custom position" : "" });
  const courses = api.openings.list.useQuery();

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as { elo?: number; side?: Side; coach?: boolean };
      if (p.elo) setElo(p.elo);
      if (p.side && !color) setSide(p.side);
      if (p.coach !== undefined) setCoach(p.coach);
    } catch { /* keep the defaults */ }
    // Load Maia while the user is still choosing, so the first reply is quick.
    void humanMove(START, { elo: 1300 }).catch(() => undefined);
  }, [color]);

  const go = () => {
    localStorage.setItem(PREFS, JSON.stringify({ elo, side: start.label ? undefined : side, coach }));
    onStart(newGame({ startFen: start.fen, label: start.label, color: side === "random" ? (Math.random() < 0.5 ? "white" : "black") : side, elo, coach }));
  };
  const list = [...(courses.data ?? [])].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <div className="mx-auto max-w-[1180px] px-8 py-7 flex gap-8 items-start">
      <div className="flex flex-col gap-3 shrink-0">
        <Board className="w-[min(calc(100vh-130px),calc(100vw-760px),560px)]" fen={start.fen} orientation={side === "black" ? "black" : "white"} />
        <p className="text-center text-sm font-semibold text-ink2">{start.label || "Starting position"}</p>
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        <h1 className="text-[1.75rem] leading-tight font-black">Play</h1>
        {problem && <p role="alert" className="text-bad font-semibold">{problem} You can start from the beginning instead.</p>}
        {unfinished && (
          <ShushiSays mood="wow" size={60}>
            <div className="flex items-center gap-3 flex-wrap"><span className="flex-1 min-w-40">You have an unfinished game against Shushi ({unfinished.elo}). Starting a new one drops it.</span><Button size="sm" onClick={() => onStart(unfinished)}><RotateCcw className="size-4" />Go back to it</Button></div>
          </ShushiSays>
        )}
        <Card className="flex flex-col gap-5">
          <div>
            <h2 className="font-extrabold">Opponent rating</h2>
            <p className="text-sm text-ink2 mb-1">Shushi plays the moves people at this level play, mistakes included.</p>
            <Range label="Opponent rating" min={MIN_ELO} max={MAX_ELO} step={50} value={elo} onCommit={setElo} />
          </div>
          <div className="flex items-center gap-4"><h2 className="font-extrabold flex-1">Your colour</h2><Segmented<Side> label="Your colour" value={side} onChange={setSide} options={[{ value: "white", label: "White" }, { value: "random", label: "Surprise me" }, { value: "black", label: "Black" }]} /></div>
          <div className="flex items-center gap-4"><div className="flex-1"><h2 className="font-extrabold">Coach</h2><p className="text-sm text-ink2">Speaks up after a blunder and offers to take it back.</p></div><Segmented label="Coach" value={coach ? "on" : "off"} onChange={(v) => setCoach(v === "on")} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} /></div>
          <label className="flex items-center gap-4"><span className="font-display font-extrabold flex-1">Start from</span>
            <select className="h-10 w-64 rounded-xl border border-line bg-panel px-3" value={start.fen}
              onChange={(e) => {
                const c = list.find((x) => x.fen === e.target.value);
                if (c) { setStart({ fen: c.fen, label: c.name }); setSide(c.side); }
                else setStart(fen && !problem && e.target.value === fen ? { fen, label: label ?? "Custom position" } : { fen: START, label: "" });
              }}>
              <option value={START}>Starting position</option>
              {fen && !problem && fen !== START && !list.some((c) => c.fen === fen) && <option value={fen}>{label ?? "Custom position"}</option>}
              {list.length > 0 && <optgroup label="Out of your openings">{list.map((c) => <option key={c.slug} value={c.fen}>{c.name} as {c.side === "white" ? "White" : "Black"}</option>)}</optgroup>}
            </select>
          </label>
        </Card>
        <Button size="lg" className="self-start min-w-48" onClick={go}><Play className="size-5" fill="currentColor" />Start game</Button>
      </div>
    </div>
  );
}
