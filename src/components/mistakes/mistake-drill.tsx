"use client";
import { ArrowRight, Eye, Lightbulb, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { BoardStage } from "@/components/games/board-stage";
import { ClassBadge } from "@/components/games/class-badge";
import { formatDate, moveNo } from "@/components/games/format";
import { judgeMove, playUci } from "@/components/games/judge";
import { Shushi, ShushiSays, type Mood } from "@/components/mascot/shushi";
import { Button, Progress } from "@/components/ui";
import type { MoveClass } from "@/lib/chess/types";
import { play, playMove } from "@/lib/sound";
import type { Outcome } from "@/lib/srs";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import type { Mistake } from "./mistakes-page";

const FAST_MS = 8000;
const arrow = (uci: string, color: Arrow["color"]): Arrow => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), color });

export function MistakeDrill({ items, onExit }: { items: Mistake[]; onExit: () => void }) {
  // Missed positions join the end of the line again.
  const [queue, setQueue] = useState(items);
  const [i, setI] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const m = queue[i];
  const onDone = useCallback((clean: boolean) => {
    if (clean) setFirstTry((n) => n + 1);
    else if (m) setQueue((q) => (q.filter((x) => x.id === m.id).length < 3 ? [...q, m] : q));
  }, [m]);

  if (!m) return (
    <div className="h-full grid place-content-center justify-items-center gap-5 text-center">
      <Shushi mood="cheer" size={160} />
      <div><h1 className="text-2xl font-black">Session done</h1><p className="mt-1 text-ink2">{firstTry} of {queue.length} right on the first try. {firstTry === queue.length ? "Those are sticking." : "The rest come back soon."}</p></div>
      <Button size="lg" autoFocus onClick={onExit}>Back to my mistakes</Button>
    </div>
  );
  return <Rep key={`${i}-${m.id}`} m={m} n={i} total={queue.length} onDone={onDone} onNext={() => setI(i + 1)} onExit={onExit} />;
}

function Rep({ m, n, total, onDone, onNext, onExit }: { m: Mistake; n: number; total: number; onDone: (clean: boolean) => void; onNext: () => void; onExit: () => void }) {
  const utils = api.useUtils();
  const grade = api.mistakes.grade.useMutation({ onSuccess: () => { void utils.progress.invalidate(); } });
  const [arrived, setArrived] = useState(!m.prevFen);
  const [status, setStatus] = useState<"ask" | "judging" | "wrong" | "right" | "shown">("ask");
  const [text, setText] = useState("");
  const [tried, setTried] = useState<{ uci: string; fen?: string } | null>(null);
  const [hint, setHint] = useState(0);
  const misses = useRef(0);
  const startedAt = useRef(Date.now());
  const ctl = useRef<AbortController | null>(null);
  const over = status === "right" || status === "shown";
  const played = playUci(m.fen, m.playedUci)!;
  const best = playUci(m.fen, m.bestUci)!;

  // Show the position before the opponent's move for a beat, then let it slide in.
  useEffect(() => {
    if (!m.prevFen) return;
    const t = setTimeout(() => { setArrived(true); play("move"); startedAt.current = Date.now(); }, 500);
    return () => clearTimeout(t);
  }, [m.prevFen]);
  useEffect(() => () => ctl.current?.abort(), []);

  const finish = (outcome: Outcome) => {
    grade.mutate({ id: m.id, outcome });
    onDone(outcome === "good" || outcome === "easy");
  };
  const onMove = (uci: string) => {
    if (!arrived || over || status === "judging") return;
    const c = (ctl.current = new AbortController());
    setStatus("judging");
    setTried({ uci });
    judgeMove({ fen: m.fen, uci, bestUci: m.bestUci, accept: m.accept, depth: useSettings.getState().engineDepth, signal: c.signal }).then((v) => {
      if (c.signal.aborted) return;
      // The move from the game was already judged, by a longer look at the whole game.
      if (v.ok && uci !== m.playedUci) {
        playMove(v.san); play("confirmation");
        setTried({ uci, fen: v.fenAfter });
        setText(v.san);
        setStatus("right");
        finish(misses.current > 1 ? "again" : misses.current || hint ? "hard" : Date.now() - startedAt.current < FAST_MS ? "easy" : "good");
      } else {
        play("error");
        misses.current++;
        setText(uci === m.playedUci ? `${v.san} is what you played in the game. ${v.why}` : `${v.san}? ${v.why}`);
        setStatus("wrong");
      }
    }).catch((e: Error) => { if (!c.signal.aborted) { setStatus("ask"); setTried(null); setText(`I could not check that move. ${e.message}`); } });
  };
  const reveal = () => { ctl.current?.abort(); setStatus("shown"); setTried({ uci: m.bestUci, fen: best.fen }); finish("again"); };

  useEffect(() => {
    if (!over) return;
    const h = (e: KeyboardEvent) => {
      if ((e.key !== " " && e.key !== "Enter") || e.repeat || (e.target as HTMLElement).closest("button,a")) return;
      e.preventDefault(); onNext();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [over, onNext]);

  const mood: Mood = status === "right" ? "cheer" : status === "wrong" ? "sad" : status === "shown" ? "happy" : "think";
  const fen = !arrived ? m.prevFen! : tried?.fen ?? m.fen;
  const marks: Record<string, "good" | "bad" | "hint"> = {};
  if (hint && !over) marks[m.bestUci.slice(0, 2)] = "hint";
  if (hint > 1 && !over) marks[m.bestUci.slice(2, 4)] = "hint";
  if (tried && status === "wrong") marks[tried.uci.slice(2, 4)] = "bad";
  if (over) marks[tried!.uci.slice(2, 4)] = "good";

  return (
    <div className="h-full flex flex-col px-5 pb-4 min-h-0">
      <header className="h-14 shrink-0 flex items-center gap-4">
        <h1 className="font-black text-lg">My mistakes</h1>
        <Progress className="flex-1 max-w-md" label="Session progress" value={(n + (over ? 1 : 0)) / total} />
        <span className="text-sm text-ink2 tabular-nums">{n + 1} of {total}</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onExit}><X className="size-4" />End session</Button>
      </header>
      <div className="flex-1 min-h-0 flex gap-6">
        <BoardStage top={<span className="text-sm font-bold">{m.myColor === "white" ? m.black : m.white}</span>} bottom={<span className="text-sm font-bold">{m[m.myColor]} <span className="font-normal text-ink2">playing {m.myColor}</span></span>}>
          <Board fen={fen} orientation={m.myColor} movable={m.myColor} onMove={onMove}
            lastMove={!arrived ? null : tried?.fen ? tried.uci : m.prevUci} marks={marks}
            arrows={arrived && status === "ask" && !hint ? [arrow(m.playedUci, "red")] : []} />
        </BoardStage>
        <aside aria-label="Drill" className="w-[360px] xl:w-[400px] shrink-0 flex flex-col justify-center gap-4">
          <div className="flex items-center gap-2 text-sm text-ink2"><ClassBadge cls={m.kind as MoveClass} size={22} />Move {moveNo(m.ply).replace(/\.+$/, "")}, {m.phase}, {formatDate(m.playedAt)}</div>
          <ShushiSays mood={mood}>
            {status === "right" ? <><b>{text} it is.</b> {tried!.uci === m.bestUci ? "Just what the engine wanted." : `As good as the engine's ${best.san}.`}</>
              : status === "shown" ? <><b>It was {best.san}.</b> You will see this one again soon.</>
              : status === "judging" ? "Let me check that..."
              : status === "wrong" ? <>{text} <b>Try again.</b></>
              : <><b>You played {played.san} here.</b> Find something better.{text && <span className="block mt-1 text-sm text-bad">{text}</span>}</>}
          </ShushiSays>
          {over && <div className="rounded-2xl border border-line bg-raised p-4 text-sm"><p className="font-semibold">About {played.san}</p><p className="mt-1 text-ink2">{m.explanation}</p><Link href={`/games/${m.gameId}?ply=${m.ply}`} className="mt-2 inline-block font-semibold text-accent hover:underline">See it in the game</Link></div>}
          {grade.isError && <p role="alert" className="text-sm text-bad">This result was not saved. {grade.error.message}</p>}
          <div className="flex gap-2">
            {over ? <Button size="lg" className="flex-1" onClick={onNext}>Next<ArrowRight className="size-5" /></Button>
              : <><Button variant="secondary" disabled={hint > 1} onClick={() => setHint(hint + 1)}><Lightbulb className="size-4" />{hint ? "Bigger hint" : "Hint"}</Button><Button variant="ghost" onClick={reveal}><Eye className="size-4" />Show me</Button></>}
          </div>
          {over && <p className="text-xs text-ink2">Space or Enter for the next one</p>}
        </aside>
      </div>
    </div>
  );
}
