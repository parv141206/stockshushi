"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, LinkButton, Spinner } from "@/components/ui";
import { api } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { Result } from "./result";
import { unitPlan } from "./run-plan";
import { Trainer } from "./trainer";
import type { Stats } from "./use-runner";

type Unit = inferRouterOutputs<AppRouter>["openings"]["startUnit"];

export function Notice({ mood, children, action }: { mood: "sad" | "sleep" | "happy"; children: React.ReactNode; action: React.ReactNode }) {
  return <div className="h-full grid place-items-center p-8"><div className="max-w-md flex flex-col gap-5"><ShushiSays mood={mood}>{children}</ShushiSays><div className="flex gap-3 justify-end">{action}</div></div></div>;
}

export function UnitSession({ course, unit }: { course: string; unit: string }) {
  const [round, setRound] = useState(0);
  // A running session must never have its data swapped, so nothing refetches this on its own.
  const q = api.openings.startUnit.useQuery({ course, unit }, { staleTime: Infinity, gcTime: 0, refetchOnMount: "always", refetchOnReconnect: false });
  const back = `/openings/${course}`;
  if (q.isError) return <Notice mood="sad" action={<><LinkButton variant="secondary" href="/openings">All openings</LinkButton><Button onClick={() => void q.refetch()}>Try again</Button></>}>I could not open this unit. {q.error.message}</Notice>;
  if (!q.data || q.isFetching) return <div className="h-full grid place-items-center"><Spinner label="Setting up the board" /></div>;
  if (!q.data.lines.length) return <Notice mood="sleep" action={<LinkButton href={back}>Back to the road</LinkButton>}>There are no lines in this unit yet.</Notice>;
  return <Session key={round} data={q.data} back={back} again={() => { setRound((n) => n + 1); void q.refetch(); }} />;
}

function Session({ data, back, again }: { data: Unit; back: string; again: () => void }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [plan] = useState(() => unitPlan(data));
  const [positions] = useState(() => ({ [data.course.slug]: data.positions }));
  const [stats, setStats] = useState<Stats | null>(null);
  const finish = api.openings.finishUnit.useMutation({
    onSuccess: () => { for (const x of [utils.openings.list, utils.openings.course, utils.openings.continueUnit, utils.openings.due, utils.progress.summary]) void x.invalidate(); },
  });
  const save = (s: Stats) => { setStats(s); finish.mutate({ course: data.course.slug, unit: data.unit.id, correct: s.correct, total: Math.max(1, s.total) }); };

  if (!stats) return <Trainer plan={plan} replies={data.replies} positions={positions} backHref={back} backLabel={`Back to ${data.course.name}`} onFinish={save} />;
  if (finish.isError) return <Notice mood="sad" action={<Button onClick={() => save(stats)}>Save again</Button>}>You finished, but I could not save it.</Notice>;
  if (!finish.data) return <div className="h-full grid place-items-center"><Spinner label="Saving" /></div>;
  const { stars, accuracy, xp, newBest } = finish.data;
  const next = data.next ? `${back}/${data.next.id}` : back;
  const missed = [...new Set(stats.missed)];
  return (
    <Result mood={stars > 1 ? "cheer" : "happy"} stars={stars} party={newBest} title={stars === 3 ? "Clean as a sharp knife" : stars === 2 ? "Nicely done" : "Finished. It gets easier from here"}
      facts={[{ label: "Right first time", value: `${Math.round(accuracy * 100)}%` }, { label: "XP", value: `+${xp}` }, { label: newBest ? "New best" : "Best so far", value: `${Math.round(Math.max(accuracy, data.best.accuracy) * 100)}%` }]}
      onPrimary={() => router.push(next)}>
      {missed.length > 0 && <p className="text-ink2">Worth another look: <b className="text-ink">{missed.slice(0, 6).join(", ")}</b>. They will be back in your review.</p>}
      <LinkButton size="lg" href={next}>{data.next ? <span className="truncate">Next: {data.next.title}</span> : "Back to the road"}</LinkButton>
      <div className="flex gap-3"><Button variant="secondary" className="flex-1" onClick={again}>Go again</Button>{data.next && <LinkButton variant="secondary" className="flex-1" href={back}>See the road</LinkButton>}</div>
    </Result>
  );
}
