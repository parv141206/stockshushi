"use client";
import { Check, Gauge, Lightbulb, Plus, RotateCcw, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board } from "@/components/board/board";
import { EvalBar } from "@/components/board/eval-bar";
import { Shushi, type Mood } from "@/components/mascot/shushi";
import { Button, Chip, Progress } from "@/components/ui";
import { formatScore } from "@/lib/chess/score";
import type { Score } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { analyse } from "@/lib/engine";
import { api } from "@/lib/trpc";
import type { RunPlan } from "./run-plan";
import type { Replies } from "./select";
import { useRunner, type Runner, type Stats } from "./use-runner";

/** "3...c5" for the move at this 0-based index. */
export const numbered = (i: number, san: string) => `${Math.floor(i / 2) + 1}${i % 2 ? "..." : ". "}${san}`;
const percent = (share: number) => (share < 0.1 ? `${(share * 100).toFixed(1).replace(/\.0$/, "")}%` : `${Math.round(share * 100)}%`);

function useStored(key: string) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(localStorage.getItem(key) === "1"), [key]);
  return [on, () => setOn((v) => { localStorage.setItem(key, v ? "0" : "1"); return !v; })] as const;
}

export interface TrainerProps {
  plan: RunPlan;
  replies: Replies;
  /** Known positions per course slug. */
  positions: Record<string, string[]>;
  backHref: string;
  backLabel: string;
  onFinish: (s: Stats) => void;
}

export function Trainer({ plan, replies, positions, backHref, backLabel, onFinish }: TrainerProps) {
  const utils = api.useUtils();
  const [session] = useState(() => crypto.randomUUID());
  const [surpriseOn, toggleSurprise] = useStored("trainer-surprise");
  const [evalOn, toggleEval] = useStored("trainer-eval");
  const [saveFailed, setSaveFailed] = useState(false);
  const answer = api.openings.answer.useMutation({
    onSuccess: (r) => { setSaveFailed(false); if (r.counted) void utils.progress.summary.invalidate(); },
    onError: () => setSaveFailed(true),
  });
  const sets = useMemo(() => new Map(Object.entries(positions).map(([k, v]) => [k, new Set(v)])), [positions]);
  const r = useRunner({
    plan, replies, surpriseOn, onFinish,
    positions: useCallback((c: string) => sets.get(c) ?? new Set<string>(), [sets]),
    onAnswer: ({ step, ...a }) => answer.mutate({ session, epd: step.epd, course: a.course, uci: a.uci, learned: a.learned, hint: a.hint, ms: a.ms }),
  });
  const { run, side } = r;
  // Stockfish needs a second or two to load. Do that now, not on the first wrong move.
  useEffect(() => { void analyse("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", { depth: 8, movetimeMs: 100 }).catch(() => undefined); }, []);

  /* Keyboard. A focused control keeps its own Enter and Space. */
  const primary = side
    ? side.phase === "bad" ? r.retry : ["good", "shown", "error"].includes(side.phase) ? r.leaveSide : null
    : r.phase === "wrong" ? r.retry : r.phase === "done" ? r.next : null;
  const keys = useRef({ primary, r });
  keys.current = { primary, r };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement).closest("input, [role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "enter") {
        if ((e.target as HTMLElement).closest("button, a")) return;
        e.preventDefault();
        keys.current.primary?.();
      } else if (k === "h") keys.current.r.askHint();
      else if (k === "r") keys.current.r.restart();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!run) return null;
  return (
    // A mouse click must not leave focus on a button, or the next Space would press it again.
    <div className="h-full min-h-0 flex flex-col px-6 pt-3 pb-5 gap-3" onClick={(e) => { if (e.detail > 0) (document.activeElement as HTMLElement | null)?.blur(); }}>
      <header className="shrink-0 h-10 flex items-center gap-4">
        <Link href={backHref} aria-label={backLabel} title={backLabel} className="size-9 grid place-items-center rounded-xl text-ink2 hover:bg-accent-soft hover:text-ink"><X className="size-5" /></Link>
        <Progress value={r.progress} label="Session progress" className="flex-1" />
        <Toggle on={surpriseOn} onClick={toggleSurprise} icon={Shuffle} label="Surprises" title="Opponents sometimes leave the course, as real players do" />
        <Toggle on={evalOn} onClick={toggleEval} icon={Gauge} label="Eval bar" title="Show Stockfish's evaluation" />
      </header>
      <div className="flex-1 min-h-0 flex gap-6">
        <div className="flex-1 min-w-0 [container-type:size] flex justify-center">
          <div className="flex gap-2 h-fit">
            {evalOn && <LiveEval fen={r.fen} orientation={r.me} paused={r.phase === "checking" || side?.phase === "checking"} />}
            <div style={{ width: `min(100cqh, calc(100cqw - ${evalOn ? 36 : 0}px))` }}>
              <Board fen={r.fen} orientation={r.me} movable={r.me} onMove={r.onMove} lastMove={r.lastMove} arrows={r.arrows} marks={r.marks} />
            </div>
          </div>
        </div>
        <Panel r={r} saveFailed={saveFailed} />
      </div>
    </div>
  );
}

function Toggle({ on, onClick, icon: Icon, label, title }: { on: boolean; onClick: () => void; icon: typeof Gauge; label: string; title: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} title={title} className={cn("h-9 px-3 rounded-xl inline-flex items-center gap-2 text-sm font-semibold border transition-colors", on ? "bg-accent-soft border-accent text-ink" : "border-line bg-raised text-ink2 hover:text-ink")}>
      <Icon className={cn("size-4", on && "text-accent")} />{label}
    </button>
  );
}

function LiveEval({ fen, orientation, paused }: { fen: string; orientation: "white" | "black"; paused: boolean }) {
  const [score, setScore] = useState<Score | null>(null);
  useEffect(() => {
    if (paused) return;
    const stop = new AbortController();
    // Skip positions that only flash by on the way to the question.
    const t = setTimeout(() => {
      const show = (x: { lines: Score[] }) => x.lines[0] && !stop.signal.aborted && setScore(x.lines[0]);
      analyse(fen, { depth: 14, movetimeMs: 700, signal: stop.signal, onUpdate: show }).then(show).catch(() => undefined);
    }, 150);
    return () => { clearTimeout(t); stop.abort(); };
  }, [fen, paused]);
  return <EvalBar score={score} orientation={orientation} />;
}

const KIND = { learn: ["New line", "accent"], drill: ["From memory", "neutral"], recall: ["Once more", "warn"], review: ["Review", "neutral"] } as const;

function Panel({ r, saveFailed }: { r: Runner; saveFailed: boolean }) {
  const run = r.run!;
  const { side } = r;
  const [kind, tone] = side ? (["What if", "warn"] as const) : KIND[run.kind];
  return (
    <aside aria-label="Coach" className="w-[344px] shrink-0 min-h-0 flex flex-col gap-3">
      <div className="shrink-0">
        <div className="flex items-center gap-2 text-sm text-ink2 min-w-0"><Chip tone={tone}>{kind}</Chip><span className="truncate">{run.line.courseName}</span></div>
        <h1 className="mt-1.5 text-lg font-black leading-snug line-clamp-2">{run.line.name}</h1>
      </div>
      <Moves r={r} />
      <Coach r={r} />
      {saveFailed && <p role="alert" className="shrink-0 rounded-xl bg-bad-soft text-bad px-3 py-2 text-sm">That answer was not saved. Is the app still running?</p>}
      <div className="shrink-0 flex flex-col gap-2.5 pb-1"><Buttons r={r} /></div>
    </aside>
  );
}

function Moves({ r }: { r: Runner }) {
  const { side } = r;
  const steps = r.run!.line.steps;
  const sans = steps.slice(0, side ? side.at : r.idx).map((s) => s.san);
  const book = sans.length;
  if (side && side.phase !== "intro") { sans.push(side.reply.san); if (side.played) sans.push(side.played.san); }
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [sans.length]);
  return (
    <ol ref={box} aria-label="Moves" className="flex-1 min-h-[60px] overflow-y-auto content-start grid grid-cols-[2rem_1fr_1fr] auto-rows-min gap-y-0.5 rounded-2xl border border-line bg-panel px-3 py-2 text-sm tabular-nums">
      {!sans.length && <li className="col-span-3 text-ink3">The moves will show up here.</li>}
      {sans.map((san, i) => (
        <li key={i} className="contents">
          {i % 2 === 0 && <span className="text-ink3 self-center">{i / 2 + 1}.</span>}
          <span className={cn("justify-self-start px-2 py-0.5 rounded-lg font-semibold", i === sans.length - 1 && "bg-accent-soft", i >= book && "text-warn")}>{san}</span>
        </li>
      ))}
    </ol>
  );
}

function Coach({ r }: { r: Runner }) {
  const { side, run, step, phase, idx, lastRight, text } = r;
  const prev = run!.line.steps[idx - 1];
  const they = prev && !prev.mine ? prev : null;
  let mood: Mood = "happy", title = "", body: React.ReactNode = null;

  if (side) {
    const name = numbered(side.at, side.reply.san);
    if (side.phase === "intro") { mood = "think"; title = "What if they play something else?"; }
    else if (side.phase === "ask") { mood = "wow"; title = `They played ${name}`; body = <>That is not in your course, but {percent(side.reply.share)} of players around your level choose it here. Find a good answer.</>; }
    else if (side.phase === "checking") { mood = "think"; title = "Let me check that"; }
    else if (side.phase === "bad") { mood = "sad"; title = `${side.played!.san} is not the answer`; body = side.text; }
    else {
      mood = side.phase === "good" ? "cheer" : "happy";
      title = side.phase === "good" ? "Good answer" : side.phase === "shown" ? "Here is one way" : "No verdict";
      body = <>{side.text}{side.best && side.best.line.length > 1 && <span className="block mt-1.5 text-sm text-ink2">Best play{side.best.score && ` (${formatScore(side.best.score)})`}: {side.best.line.join(" ")}</span>}</>;
    }
  } else if (phase === "checking") { mood = "think"; title = "Let me check that"; }
  else if (phase === "wrong") { mood = "sad"; title = `${r.tried!.san} is not it`; body = text; }
  else if (phase === "done") {
    mood = "cheer"; title = run!.kind === "learn" ? "Now you know it" : run!.kind === "drill" ? "Line done" : "Got it";
    body = run!.kind === "learn" ? "Next, the same line from memory. No arrows this time." : lastRight?.note;
  } else if (text) { mood = "think"; title = run!.kind === "learn" ? "Almost" : "Close"; body = text; }
  else if (run!.kind === "learn") {
    title = phase === "ask" && step ? `Play ${step.san}` : lastRight?.san ?? "A new line";
    body = phase === "ask" && step ? (
      <>{they?.note && <span className="block mb-1.5 text-ink2">{they.san}: {they.note}</span>}{step.note ?? "Follow the arrow."}</>
    ) : "Watch the moves, then play along.";
  } else {
    title = phase === "ask" ? "Your move" : lastRight ? `${lastRight.san}, yes` : "Here we go";
    body = phase === "ask" ? (
      <>
        {lastRight && <span className="block mb-1.5"><b>{lastRight.san}.</b> {lastRight.note ?? "Right."}</span>}
        <span className="text-ink2">{run!.kind === "recall" && !lastRight ? "This one slipped before. What was it?" : they ? `They played ${numbered(idx - 1, they.san)}.` : "You start."}</span>
      </>
    ) : lastRight?.note;
  }
  return (
    <div className="min-h-0 max-h-[62%] flex flex-col">
      <div aria-live="polite" className="min-h-0 overflow-y-auto rounded-3xl rounded-bl-lg border border-line bg-raised shadow-soft px-4 py-3">
        <p className="font-display font-extrabold text-base">{title}</p>
        {body && <div className="mt-1 leading-relaxed">{body}</div>}
      </div>
      <Shushi mood={mood} size={84} className="mt-3 ml-1" />
    </div>
  );
}

function Buttons({ r }: { r: Runner }) {
  const { side, phase, run } = r;
  if (side) {
    const back = phase === "done" ? "Done with this one" : "Back to the line";
    if (side.phase === "bad") return <><Button size="lg" onClick={r.retry}>Try again</Button><Button variant="secondary" onClick={r.showBest}>Show me</Button></>;
    if (side.phase === "good" || side.phase === "shown") return <><Button size="lg" onClick={r.leaveSide}>{back}</Button><div className="flex gap-2.5"><AddBranch key={side.moves.join()} r={r} />{r.canAnother && <Button variant="secondary" onClick={r.startSurprise}>Another</Button>}</div></>;
    if (side.phase === "error") return <Button size="lg" onClick={r.leaveSide}>{back}</Button>;
    return <div className="flex gap-2.5"><Button variant="secondary" className="flex-1" disabled={side.phase !== "ask"} onClick={r.showBest}>Show me</Button><Button variant="ghost" className="flex-1" onClick={r.leaveSide}>{back}</Button></div>;
  }
  if (phase === "wrong") return <Button size="lg" onClick={r.retry}>Try again</Button>;
  const what = <Button variant="secondary" disabled={!r.canSurprise} title={r.canSurprise ? undefined : "No common sidestep here"} onClick={r.startSurprise}><Shuffle className="size-4" />What if they play something else?</Button>;
  if (phase === "done") return <><Button size="lg" onClick={r.next}>{run!.kind === "learn" ? "Test me" : "Next"}</Button>{run!.kind !== "learn" && what}</>;
  const restart = <Button variant="secondary" className="flex-1" onClick={r.restart}><RotateCcw className="size-4" />Restart<Key k="R" /></Button>;
  if (run!.kind === "learn") return <><Button variant="secondary" onClick={r.skipLearn}>I know this one, test me</Button><div className="flex">{restart}</div></>;
  return <><div className="flex gap-2.5"><Button variant="secondary" className="flex-1" disabled={phase !== "ask"} onClick={r.askHint}><Lightbulb className="size-4" />Hint<Key k="H" /></Button>{restart}</div>{what}</>;
}
const Key = ({ k }: { k: string }) => <kbd className="ml-0.5 rounded-md border border-line px-1.5 text-[11px] font-sans font-semibold text-ink3">{k}</kbd>;

function AddBranch({ r }: { r: Runner }) {
  const side = r.side!;
  const utils = api.useUtils();
  const add = api.openings.addLine.useMutation({
    onSuccess: () => { void utils.openings.list.invalidate(); void utils.openings.course.invalidate(); void utils.progress.summary.invalidate(); },
  });
  if (!side.best) return null;
  const save = () => add.mutate({ course: r.run!.line.course, name: `Against ${numbered(side.at, side.reply.san)}`, moves: [...side.moves, side.best!.uci] });
  return (
    <Button variant={add.isSuccess ? "good" : "secondary"} className="flex-1" disabled={add.isPending || add.isSuccess} onClick={save} title={`Saves ${side.best.san} as your answer`}>
      {add.isSuccess ? <><Check className="size-4" />In your course</> : <><Plus className="size-4" />{add.isError ? "Not saved, try again" : "Add to my course"}</>}
    </Button>
  );
}
