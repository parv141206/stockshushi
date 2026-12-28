"use client";
import { ArrowLeft, Swords } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Chess } from "chess.js";
import { Shushi, ShushiSays } from "@/components/mascot/shushi";
import { Button, Card, LinkButton, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { sideToMove } from "@/lib/chess/classify";
import { humanMove } from "@/lib/engine";
import { play, playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { MoveTask } from "./move-task";

const ROUNDS = 5;
export const playHref = (fen: string, color: string, label: string) => `/play?${new URLSearchParams({ fen, color, label })}`;

export function PlanQuiz({ slug }: { slug: string }) {
  const { data, error } = api.progress.middlegames.useQuery();
  const plan = data?.plans.find((p) => p.slug === slug);
  const [run, setRun] = useState(0);
  if (error) return <div className="p-10"><ShushiSays mood="sad">This plan could not be loaded. {error.message}</ShushiSays></div>;
  if (!data) return <div className="h-full grid place-items-center"><Spinner /></div>;
  if (!plan) return <div className="mx-auto max-w-xl p-10"><ShushiSays mood="think">That opening is not on your path. Switch it on in Settings and its plans appear here.<div className="mt-3"><LinkButton size="sm" href="/middlegames">Back to middlegames</LinkButton></div></ShushiSays></div>;
  return <Quiz key={run} plan={plan} again={() => setRun((r) => r + 1)} />;
}

interface Plan { slug: string; name: string; side: "white" | "black"; plans: string[]; pawnStructure: string; fen: string; lastMove: string }

function Quiz({ plan, again }: { plan: Plan; again: () => void }) {
  const elo = useSettings((s) => s.elo);
  const utils = api.useUtils();
  const [pos, setPos] = useState({ fen: plan.fen, last: plan.lastMove });
  const [results, setResults] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState("");
  const log = api.progress.middlegameMove.useMutation({ onSuccess: () => void utils.progress.invalidate() });
  const mine = sideToMove(pos.fen) === plan.side;

  const reply = useCallback(async (fen: string, signal: AbortSignal) => {
    setFailed("");
    try {
      const [m] = await Promise.all([humanMove(fen, { elo, signal }), new Promise((r) => setTimeout(r, 500))]);
      if (signal.aborted) return;
      const c = new Chess(fen);
      playMove(c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] }).san);
      if (c.isGameOver()) setFinished(true);
      setPos({ fen: c.fen(), last: m.uci });
    } catch (e) { if (!signal.aborted) setFailed((e as Error).message); }
  }, [elo]);
  useEffect(() => {
    if (mine || finished) return;
    const c = new AbortController();
    void reply(pos.fen, c.signal);
    return () => c.abort();
  }, [mine, finished, pos.fen, reply]);
  useEffect(() => { if (finished) play("victory"); }, [finished]);

  const good = results.filter(Boolean).length;
  if (finished) return (
    <div className="h-full grid place-items-center p-8">
      <Card className="w-[460px] p-7 flex flex-col items-center text-center gap-4">
        <Shushi mood={good >= 4 ? "cheer" : good >= 2 ? "happy" : "think"} size={120} />
        <div><h1 className="text-2xl font-black">{good} of {results.length} on the first try</h1><p className="text-ink2 mt-1">{good >= 4 ? "You know what this position wants." : "Read the plans once more, then go again. It sticks fast."}</p></div>
        <div className="flex gap-2 w-full"><Button size="lg" className="flex-1" autoFocus onClick={again}>Go again</Button><LinkButton size="lg" variant="secondary" className="flex-1" href={playHref(pos.fen, plan.side, `${plan.name} middlegame`)}>Play it out</LinkButton></div>
        <Link href="/middlegames" className="text-sm font-semibold text-accent hover:underline">Back to middlegames</Link>
      </Card>
    </div>
  );
  return (
    <MoveTask key={pos.fen} fen={pos.fen} side={plan.side} lastMove={pos.last} nextLabel={results.length >= ROUNDS ? "See the result" : "Continue"}
      busy={failed ? undefined : mine ? undefined : "Your opponent is thinking..."}
      onFirstTry={(ok) => { setResults((r) => [...r, ok]); log.mutate({ ref: `plan|${plan.slug}`, correct: ok }); }}
      onNext={(fen, uci) => { setPos({ fen, last: uci }); if (results.length >= ROUNDS || new Chess(fen).isGameOver()) setFinished(true); }}
      heading={<>
        <div>
          <Link href="/middlegames" className="inline-flex items-center gap-1 text-sm font-semibold text-ink2 hover:text-ink"><ArrowLeft className="size-4" />Middlegames</Link>
          <h1 className="text-2xl font-black leading-tight mt-1">{plan.name}</h1>
          <div className="flex gap-1.5 mt-3" role="img" aria-label={`${results.length} of ${ROUNDS} moves done`}>{Array.from({ length: ROUNDS }, (_, i) => <span key={i} className={cn("h-2.5 flex-1 rounded-full", results[i] === undefined ? "bg-line" : results[i] ? "bg-good" : "bg-warn")} />)}</div>
        </div>
        <Card className="p-4"><h2 className="font-extrabold mb-1.5">Your plans</h2><ul className="flex flex-col gap-1.5 text-sm text-ink2 list-disc pl-4">{plan.plans.map((p) => <li key={p}>{p}</li>)}</ul></Card>
        {failed && <div role="alert" className="text-bad text-sm">The opponent could not move. {failed} <LinkButton size="sm" variant="secondary" href={playHref(pos.fen, plan.side, plan.name)}><Swords className="size-4" />Play it out</LinkButton></div>}
      </>} />
  );
}
