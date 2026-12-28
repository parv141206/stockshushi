"use client";
import confetti from "canvas-confetti";
import { Chess } from "chess.js";
import { ArrowRight, Compass, ExternalLink, Flame, Lightbulb, Pencil, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { Shushi, ShushiSays, type Mood } from "@/components/mascot/shushi";
import { Button, buttonClass, Chip, LinkButton, Spinner } from "@/components/ui";
import type { Color } from "@/lib/chess/types";
import { winPercentFor } from "@/lib/chess/score";
import { analyse } from "@/lib/engine";
import { play, playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { themeName } from "./themes";

interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; again: boolean }
/** watch = the other side is moving, solve = your move, solved / shown = finished */
type Phase = "loading" | "watch" | "solve" | "solved" | "shown" | "none" | "error";

const uciMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const PRAISE = ["Nice one!", "Clean!", "You saw it!", "Tasty move.", "Sharp eyes!", "That is the one."];
const name = (c: Color) => (c === "white" ? "White" : "Black");

export function PuzzleTrainer({ theme, onChangeRating }: { theme?: string; onChangeRating: () => void }) {
  const utils = api.useUtils();
  const stats = api.puzzles.stats.useQuery();
  const attempt = api.puzzles.attempt.useMutation();
  const rating = useSettings((s) => s.puzzleRating);
  const placement = useSettings((s) => s.placement);
  const [placed, setPlaced] = useState(false);
  const pieces = useSettings((s) => s.pieces);

  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [fen, setFen] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  /** Index in puzzle.moves of the move to play next. */
  const [at, setAt] = useState(0);
  const [hint, setHint] = useState(0);
  const [marks, setMarks] = useState<Record<string, "good" | "bad">>({});
  const [wrong, setWrong] = useState<string | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [missed, setMissed] = useState(false);
  const [streak, setStreak] = useState(0);
  const [praise, setPraise] = useState("");

  /** What is true about the current puzzle but never drawn directly. */
  const run = useRef({ id: "", reported: false, started: 0, hinted: false, token: 0 });
  const timers = useRef<number[]>([]);
  const thinking = useRef<AbortController | null>(null);
  const upcoming = useRef<Promise<Puzzle | null> | null>(null);
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current = []; thinking.current?.abort(); };

  const fetchNext = useCallback((exclude: string[]) => utils.client.puzzles.next.query({ theme, exclude }), [utils, theme]);

  const load = useCallback(async () => {
    quiet();
    const token = ++run.current.token;
    setPhase("loading");
    let p: Puzzle | null;
    try {
      p = await (upcoming.current ?? fetchNext(run.current.id ? [run.current.id] : [])).catch(() => fetchNext([]));
    } catch {
      if (token === run.current.token) setPhase("error");
      return;
    }
    if (token !== run.current.token) return;
    upcoming.current = null;
    setWrong(null); setMarks({}); setHint(0); setDelta(null); setMissed(false); setPlaced(false); setLast(null); setPuzzle(p);
    if (!p) return setPhase("none");
    run.current = { id: p.id, reported: false, started: 0, hinted: false, token };
    setFen(p.fen);
    setPhase("watch");
    // During placement the next puzzle depends on this result, so it is not fetched ahead.
    upcoming.current = useSettings.getState().placement > 0 ? null : fetchNext([p.id]);
    upcoming.current?.catch(() => undefined);
    later(550, () => {
      const c = new Chess(p.fen);
      const m = c.move(uciMove(p.moves[0]!));
      setFen(c.fen()); setLast(p.moves[0]!); setAt(1); setPhase("solve");
      playMove(m.san);
      run.current.started = Date.now();
    });
  }, [fetchNext]);

  useEffect(() => {
    // A clicked theme link would otherwise keep the focus and swallow Enter.
    if (document.activeElement instanceof HTMLAnchorElement) document.activeElement.blur();
    const r = run.current;
    void load();
    return () => { r.token++; upcoming.current = null; quiet(); };
  }, [load]);

  /** Counts once per puzzle, at the first thing that decides it. */
  const report = (correct: boolean) => {
    if (!puzzle || run.current.reported) return;
    run.current.reported = true;
    const token = run.current.token;
    setMissed(!correct);
    setStreak((s) => (correct ? s + 1 : 0));
    if (correct && (streak + 1) % 5 === 0) void confetti({ particleCount: 70, spread: 70, origin: { x: 0.8, y: 0.6 }, disableForReducedMotion: true });
    attempt.mutate({ id: puzzle.id, correct, usedHint: run.current.hinted, ms: Date.now() - run.current.started }, {
      onSuccess: (r) => {
        if (useSettings.getState().placement > 0 && r.placement === 0) { setPlaced(true); void confetti({ particleCount: 90, spread: 75, origin: { x: 0.8, y: 0.6 }, disableForReducedMotion: true }); }
        useSettings.setState({ puzzleRating: r.rating, placement: r.placement });
        if (token === run.current.token) setDelta(r.delta);
        void utils.puzzles.stats.invalidate();
        void utils.progress.summary.invalidate();
      },
    });
  };

  const explain = async (before: string, uci: string, me: Color) => {
    const c = new Chess(before);
    const san = c.move(uciMove(uci)).san;
    setWrong(`${san} is not it. Have another look.`);
    if (c.isGameOver()) return setWrong(`${san} ends the game in a draw. There is a win here.`);
    thinking.current?.abort();
    const abort = (thinking.current = new AbortController());
    try {
      const { lines: [best] } = await analyse(c.fen(), { depth: 14, movetimeMs: 900, signal: abort.signal });
      if (!best?.pv[0] || abort.signal.aborted) return;
      const reply = c.move(uciMove(best.pv[0])).san;
      const win = winPercentFor(best, me);
      const them = name(me === "white" ? "black" : "white");
      const mated = best.mate !== null && best.mate < 0 === (me === "white");
      setWrong(
        c.isCheckmate() ? `${san} allows ${reply}, checkmate.`
        : mated ? `${san} allows ${reply}, and ${them} mates by force.`
        : win < 40 ? `After ${san}, ${them} plays ${reply} and you are worse.`
        : win < 65 ? `After ${san}, ${them} answers ${reply} and it is about even. You have better.`
        : `${san} keeps you ahead after ${reply}, but there is something stronger.`,
      );
    } catch { /* the short message above is enough */ }
  };

  const finish = (how: "solved" | "shown") => { setPhase(how); setHint(0); if (how === "solved") { setPraise(PRAISE[Math.floor(Math.random() * PRAISE.length)]!); play("confirmation"); } };

  const onMove = (uci: string) => {
    if (!puzzle || !fen || phase !== "solve") return;
    const want = puzzle.moves[at]!;
    const c = new Chess(fen);
    const m = c.move(uciMove(uci));
    const isLast = at === puzzle.moves.length - 1;
    if (uci !== want && !(isLast && c.isCheckmate())) {
      report(false);
      play("error");
      setMarks({ [m.to]: "bad" });
      later(900, () => setMarks({}));
      void explain(fen, uci, m.color === "w" ? "white" : "black");
      return;
    }
    thinking.current?.abort();
    setWrong(null); setHint(0); setFen(c.fen()); setLast(uci); setMarks({ [m.to]: "good" });
    playMove(m.san);
    if (isLast) { report(true); finish("solved"); return; }
    setPhase("watch");
    later(420, () => {
      const reply = puzzle.moves[at + 1]!;
      const r = c.move(uciMove(reply));
      setMarks({}); setFen(c.fen()); setLast(reply); setAt(at + 2); setPhase("solve");
      playMove(r.san);
    });
  };

  const askHint = () => { run.current.hinted = true; thinking.current?.abort(); setWrong(null); setHint((h) => Math.min(2, h + 1)); };

  const showSolution = () => {
    if (!puzzle || !fen || phase !== "solve") return;
    report(false);
    quiet(); setWrong(null); setMarks({}); setHint(0); setPhase("watch");
    const c = new Chess(fen);
    puzzle.moves.slice(at).forEach((uci, i, all) =>
      later(250 + i * 800, () => {
        const m = c.move(uciMove(uci));
        setFen(c.fen()); setLast(uci); playMove(m.san);
        if (i === all.length - 1) finish("shown");
      }));
  };

  const over = phase === "solved" || phase === "shown";
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.key !== " " && e.key !== "Enter")) return;
      const el = e.target as HTMLElement;
      if (!over || el.closest("input, textarea, [role=dialog]") || (e.key === "Enter" && el.closest("a"))) return;
      e.preventDefault();
      if (el instanceof HTMLButtonElement) el.blur();
      void load();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [over, load]);

  if (phase === "error" || phase === "none" || !puzzle || !fen) {
    return (
      <div className="h-full grid place-items-center p-8">
        {phase === "error" ? <Empty mood="sad" title="That puzzle did not load"><Button onClick={() => void load()}><RefreshCw className="size-4" />Try again</Button></Empty>
        : phase !== "none" ? <Spinner label="Finding a puzzle" />
        : stats.data?.ready === false ? <Empty mood="sleep" title="No puzzles here yet"><p className="text-ink2">Run <code className="rounded-lg bg-panel border border-line px-2 py-1 text-ink">pnpm run setup</code> once to fetch them, then come back.</p></Empty>
        : theme === "missed" ? <Empty mood="cheer" title="No missed puzzles left"><LinkButton href="/puzzles">Back to the smart mix</LinkButton></Empty>
        : <Empty mood="think" title="Nothing for this theme"><LinkButton href="/puzzles">Try the smart mix</LinkButton></Empty>}
      </div>
    );
  }

  const me: Color = puzzle.fen.split(" ")[1] === "w" ? "black" : "white";
  const want = puzzle.moves[at];
  const arrows: Arrow[] = phase === "solve" && hint === 2 && want ? [{ from: want.slice(0, 2), to: want.slice(2, 4), color: "blue" }] : [];
  const hinted: Record<string, "good" | "bad" | "hint"> = phase === "solve" && hint > 0 && want ? { [want.slice(0, 2)]: "hint", ...marks } : marks;
  const says: [Mood, React.ReactNode] =
    over && placed ? ["cheer", <>Found it. You start at <b>{rating}</b>, and from here it moves in small steps.</>]
    : phase === "solved" ? (missed ? ["happy", "There it is. This one will come back later so it sticks."] : ["cheer", `${praise}${streak > 1 ? ` That is ${streak} in a row.` : ""}`])
    : phase === "shown" ? ["happy", "That was the idea. You will see this one again."]
    : wrong ? ["sad", wrong]
    : hint === 1 ? ["think", "Look at this piece. What can it do?"]
    : hint === 2 ? ["think", "This is the move. Play it and see why it works."]
    : at > 1 ? ["happy", missed ? "Yes. Keep going." : "Good. Now finish it."]
    : ["think", puzzle.again ? `You have met this one before. Find the best move for ${name(me)}.` : `Find the best move for ${name(me)}.`];

  // The board stays on our colour throughout: onMove ignores anything outside "solve", and a board that starts view-only never gets its mouse handlers.
  return (
    <div className="min-h-full flex justify-center items-center p-5">
      {/* As big as the window allows, in whole squares so no gap shows at the edge. The panel is as tall as the board. */}
      <div className="w-full flex justify-center gap-5">
        <Board className="w-[round(down,min(100%_-_292px,100vh_-_40px),8px)] shrink-0" fen={fen} orientation={me} movable={me} onMove={onMove} lastMove={last} marks={hinted} arrows={arrows} />
        <div className="w-[272px] shrink-0 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-xl font-black leading-tight">{theme ? themeName(theme) ?? "Puzzles" : "Smart mix"}</h1>
            <p className="text-sm text-ink2 flex items-center gap-1.5 mt-0.5"><img alt="" src={`/pieces/${pieces}/${me[0]}K.svg`} className="size-5" />{name(me)} to move</p>
          </div>
          {streak > 0 && <Chip tone="accent" className="ml-auto" title="Solved in a row"><Flame className="size-3.5 text-accent" fill="currentColor" />{streak}</Chip>}
        </div>

        <div className="rounded-3xl border border-line bg-raised shadow-soft px-5 py-4 flex items-center">
          <div>
            <div className="text-xs font-semibold text-ink3">{placement > 0 ? `Finding your level, ${placement} to go` : "Your puzzle rating"}</div>
            <button type="button" title="Change my puzzle rating" onClick={onChangeRating} className="group flex items-center gap-2 font-display font-black text-3xl tabular-nums leading-tight">{rating}<Pencil className="size-4 text-ink3 opacity-60 group-hover:opacity-100 group-hover:text-accent" /></button>
          </div>
          {delta !== null && <Chip tone={delta >= 0 ? "good" : "bad"} className="ml-auto text-sm h-7 tabular-nums">{delta >= 0 ? `+${delta}` : delta}</Chip>}
        </div>

        <ShushiSays mood={says[0]} size={64}>{says[1]}</ShushiSays>

        {over && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              <Chip>Puzzle rating {puzzle.rating}</Chip>
              {puzzle.themes.map((t) => <Link key={t} href={`/puzzles?theme=${encodeURIComponent(t)}`} title="Train this theme"><Chip tone="accent" className="hover:brightness-95">{themeName(t)}</Chip></Link>)}
            </div>
            <div className="flex gap-1 -ml-3">
              <Link href={`/explorer?fen=${encodeURIComponent(solveFen(puzzle))}`} className={buttonClass("ghost", "sm")}><Compass className="size-4" />Explore</Link>
              <a href={`https://lichess.org/training/${puzzle.id}`} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")}><ExternalLink className="size-4" />Lichess</a>
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-3 pb-1">
          {over ? (
            <Button size="lg" onClick={() => void load()}>Next puzzle<ArrowRight className="size-5" /></Button>
          ) : (
            <>
              <Button variant="secondary" size="lg" disabled={phase !== "solve" || hint === 2} onClick={askHint}><Lightbulb className="size-5" />{hint === 0 ? "Hint" : "Show the move"}</Button>
              <Button variant="ghost" size="sm" disabled={phase !== "solve"} onClick={showSolution}>Show solution</Button>
            </>
          )}
          <p className="text-center text-xs text-ink3 h-4">{over ? "Space or Enter for the next one" : ""}</p>
        </div>
        </div>
      </div>
    </div>
  );
}

/** The position the solver first sees, after the setup move. */
function solveFen(p: Puzzle) {
  const c = new Chess(p.fen);
  c.move(uciMove(p.moves[0]!));
  return c.fen();
}

function Empty({ mood, title, children }: { mood: Mood; title: string; children: React.ReactNode }) {
  return <div className="text-center flex flex-col items-center gap-4"><Shushi mood={mood} size={120} /><h1 className="text-2xl font-black">{title}</h1>{children}</div>;
}
