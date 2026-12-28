"use client";
import confetti from "canvas-confetti";
import { Chess } from "chess.js";
import { Compass, ExternalLink, Flame, RefreshCw, SkipForward, Trophy } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { Shushi, ShushiSays } from "@/components/mascot/shushi";
import { Button, buttonClass, Chip, LinkButton, Spinner } from "@/components/ui";
import type { Color } from "@/lib/chess/types";
import { play, playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { themeName } from "./themes";

interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[] }
type Phase = "intro" | "loading" | "watch" | "solve" | "solved" | "over" | "error";

const uciMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** One miss ends the run. No clock, no hints, one skip. Every puzzle is a little harder than the last. */
export function PuzzleStreak() {
  const utils = api.useUtils();
  const streaks = api.puzzles.streaks.useQuery();
  const attempt = api.puzzles.attempt.useMutation({ onSuccess: () => { void utils.puzzles.stats.invalidate(); void utils.progress.summary.invalidate(); } });
  const save = api.puzzles.streakSave.useMutation();

  const [phase, setPhase] = useState<Phase>("intro");
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState("");
  const [last, setLast] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [score, setScore] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [marks, setMarks] = useState<Record<string, "good" | "bad">>({});
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [missedSan, setMissedSan] = useState("");
  /** Best score before this run, to know when it is beaten. */
  const [toBeat, setToBeat] = useState(0);

  const run = useRef({ id: "", token: 0, seen: [] as string[], started: 0, peak: 0 });
  const ahead = useRef<{ solved: number; p: Promise<Puzzle | null> } | null>(null);
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => { const r = run.current; return () => { r.token++; quiet(); }; }, []);

  const fetchAt = useCallback((solved: number) => utils.client.puzzles.streakNext.query({ solved, exclude: run.current.seen }), [utils]);

  const load = async (solved: number) => {
    quiet();
    const token = ++run.current.token;
    setPhase("loading"); setMarks({}); setArrows([]);
    let p: Puzzle | null = null;
    try {
      p = ahead.current?.solved === solved ? await ahead.current.p.catch(() => fetchAt(solved)) : await fetchAt(solved);
    } catch { /* shown below */ }
    if (token !== run.current.token) return;
    ahead.current = null;
    if (!p) return setPhase("error");
    const got = p;
    run.current.seen.push(got.id);
    setPuzzle(got); setFen(got.fen); setLast(null); setPhase("watch");
    ahead.current = { solved: solved + 1, p: fetchAt(solved + 1) };
    ahead.current.p.catch(() => undefined);
    later(500, () => {
      const c = new Chess(got.fen);
      const m = c.move(uciMove(got.moves[0]!));
      setFen(c.fen()); setLast(got.moves[0]!); setAt(1); setPhase("solve");
      playMove(m.san);
      run.current.started = Date.now();
    });
  };

  const start = () => {
    run.current = { id: crypto.randomUUID(), token: run.current.token, seen: [], started: 0, peak: 0 };
    ahead.current = null;
    setToBeat(Math.max(streaks.data?.best?.score ?? 0, toBeat, score));
    setScore(0); setSkipped(false);
    void load(0);
  };

  const skip = () => { setSkipped(true); ahead.current = null; void load(score); };

  const onMove = (uci: string) => {
    if (!puzzle || phase !== "solve") return;
    const want = puzzle.moves[at]!;
    const c = new Chess(fen);
    const m = c.move(uciMove(uci));
    const isLast = at === puzzle.moves.length - 1;
    const report = (correct: boolean) => attempt.mutate({ id: puzzle.id, correct, usedHint: false, ms: Date.now() - run.current.started, rated: false });

    if (uci !== want && !(isLast && c.isCheckmate())) {
      report(false);
      play("error");
      setPhase("over"); setMissedSan(m.san); setMarks({ [m.to]: "bad" });
      setArrows([{ from: want.slice(0, 2), to: want.slice(2, 4), color: "green" }]);
      if (score > toBeat && score >= 3) void confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, disableForReducedMotion: true });
      void utils.puzzles.streaks.invalidate();
      return;
    }
    setFen(c.fen()); setLast(uci); setMarks({ [m.to]: "good" });
    playMove(m.san);
    if (isLast) {
      report(true);
      play("confirmation");
      const n = score + 1;
      run.current.peak = Math.max(run.current.peak, puzzle.rating);
      save.mutate({ id: run.current.id, score: n, peak: run.current.peak });
      setScore(n); setPhase("solved");
      later(650, () => void load(n));
      return;
    }
    setPhase("watch");
    later(380, () => {
      const reply = puzzle.moves[at + 1]!;
      const r = c.move(uciMove(reply));
      setMarks({}); setFen(c.fen()); setLast(reply); setAt(at + 2); setPhase("solve");
      playMove(r.san);
    });
  };

  /** Plays the rest of the missed puzzle on the board. */
  const showSolution = () => {
    if (!puzzle) return;
    quiet(); setMarks({}); setArrows([]);
    const c = new Chess(fen);
    puzzle.moves.slice(at).forEach((uci, i) => later(200 + i * 800, () => { const m = c.move(uciMove(uci)); setFen(c.fen()); setLast(uci); setAt(at + i + 1); playMove(m.san); }));
  };

  const go = useRef(start);
  go.current = start;
  useEffect(() => {
    if (phase !== "over" && phase !== "intro") return;
    const h = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.key !== "Enter" && e.key !== " ") || (e.target as HTMLElement).closest("a,button,input")) return;
      e.preventDefault(); go.current();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [phase]);

  const best = Math.max(streaks.data?.best?.score ?? 0, toBeat, score);

  if (phase === "intro") {
    return (
      <div className="min-h-full grid place-items-center p-8">
        <div className="max-w-md flex flex-col items-center gap-6 text-center">
          <Shushi mood="cheer" size={140} />
          <div><h1 className="text-3xl font-black">Puzzle streak</h1><p className="mt-2 text-ink2">How many can you solve in a row? They start easy and get harder each time. One wrong move ends the run. There is no clock, so take your time, and you can skip one puzzle.</p></div>
          {best > 0 && <Chip tone="accent" className="h-8 text-sm"><Trophy className="size-4 text-accent" />Your best is {best}</Chip>}
          <Button size="lg" className="min-w-52" disabled={streaks.isPending} onClick={start}><Flame className="size-5" />Start</Button>
          <p className="text-sm text-ink3">Your puzzle rating stays as it is.</p>
        </div>
      </div>
    );
  }
  if (phase === "error" || !puzzle) {
    return (
      <div className="h-full grid place-items-center p-8">
        {phase !== "error" ? <Spinner label="Finding a puzzle" /> : (
          <div className="flex flex-col items-center gap-4 text-center">
            <Shushi mood="sad" size={120} /><h1 className="text-2xl font-black">The next puzzle did not load</h1><p className="text-ink2">Your run is safe at {score}.</p>
            <div className="flex gap-2"><Button onClick={() => void load(score)}><RefreshCw className="size-4" />Try again</Button><LinkButton href="/puzzles" variant="secondary">Normal puzzles</LinkButton></div>
          </div>
        )}
      </div>
    );
  }

  const me: Color = puzzle.fen.split(" ")[1] === "w" ? "black" : "white";
  const over = phase === "over";
  const record = score > toBeat;
  return (
    <div className="min-h-full flex justify-center items-center p-5">
      <div className="w-full flex justify-center gap-5">
        <Board className="w-[round(down,min(100%_-_292px,100vh_-_40px),8px)] shrink-0" fen={fen} orientation={me} movable={me} onMove={onMove} lastMove={last} marks={marks} arrows={arrows} />
        <div className="w-[272px] shrink-0 flex flex-col gap-4">
          <h1 className="text-xl font-black leading-tight">Puzzle streak</h1>
          <div className="rounded-3xl border border-line bg-raised shadow-soft px-5 py-4 flex items-center gap-3">
            <Flame className="size-11 text-accent" fill={score ? "currentColor" : "none"} />
            <div><div className="font-display font-black text-5xl leading-none tabular-nums" aria-label={`Streak ${score}`}>{score}</div></div>
            <div className="ml-auto text-right"><div className="text-xs font-semibold text-ink3">Best</div><div className="font-display font-black text-2xl tabular-nums leading-tight">{best}</div></div>
          </div>

          {over ? (
            <ShushiSays mood={record && score ? "cheer" : "sad"} size={64}><b>{score === 0 ? "Everyone trips on the first one sometimes." : record ? `${score} in a row, a new best!` : `The run ends at ${score}.`}</b> {missedSan} was not it. The green arrow shows the right move.</ShushiSays>
          ) : (
            <ShushiSays mood={phase === "solved" ? "cheer" : at > 1 ? "happy" : "think"} size={64}>{phase === "solved" ? "Yes! Next one." : at > 1 ? "Good. Now finish it." : `Find the best move for ${me === "white" ? "White" : "Black"}.`}</ShushiSays>
          )}
          <div className="flex flex-wrap gap-1.5"><Chip>Puzzle rating {puzzle.rating}</Chip>{over && puzzle.themes.map((t) => <Link key={t} href={`/puzzles?theme=${encodeURIComponent(t)}`} title="Train this theme"><Chip tone="accent" className="hover:brightness-95">{themeName(t)}</Chip></Link>)}</div>
          {save.isError && <p role="alert" className="text-sm text-bad">This run is not being saved. {save.error.message}</p>}
          {over && (
            <div className="flex gap-1 -ml-3">
              <Link href={`/explorer?fen=${encodeURIComponent(fen)}`} className={buttonClass("ghost", "sm")}><Compass className="size-4" />Explore</Link>
              <a href={`https://lichess.org/training/${puzzle.id}`} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}><ExternalLink className="size-4" />Lichess</a>
            </div>
          )}
          <div className="mt-auto flex flex-col gap-3 pb-1">
            {over ? (
              <>
                <Button size="lg" onClick={start}><Flame className="size-5" />New run</Button>
                <Button variant="secondary" disabled={at >= puzzle.moves.length} onClick={showSolution}>Play out the solution</Button>
                <p className="text-center text-xs text-ink3 h-4">Space or Enter for a new run</p>
              </>
            ) : (
              <Button variant="secondary" size="lg" disabled={skipped || phase !== "solve"} title="Swap this puzzle for another. Once per run." onClick={skip}><SkipForward className="size-5" />{skipped ? "Skip used" : "Skip this one"}</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
