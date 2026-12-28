"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { Button, LinkButton, Spinner } from "@/components/ui";
import { api } from "@/lib/trpc";
import type { AppRouter } from "@/server/api/root";
import { Result } from "./result";
import { reviewPlan } from "./run-plan";
import { Trainer } from "./trainer";
import { Notice } from "./unit-session";
import type { Stats } from "./use-runner";

type Due = inferRouterOutputs<AppRouter>["openings"]["due"];

export function Review() {
  const [extra, setExtra] = useState(false);
  const [round, setRound] = useState(0);
  const q = api.openings.due.useQuery({ extra }, { staleTime: Infinity, gcTime: 0, refetchOnMount: "always", refetchOnReconnect: false });
  const load = (e: boolean) => { setRound((n) => n + 1); if (e === extra) void q.refetch(); else setExtra(e); };
  if (q.isError) return <Notice mood="sad" action={<Button onClick={() => void q.refetch()}>Try again</Button>}>I could not load your review. {q.error.message}</Notice>;
  if (!q.data || q.isFetching) return <div className="h-full grid place-items-center"><Spinner label="Picking your positions" /></div>;
  if (!q.data.known) return <Notice mood="happy" action={<LinkButton href="/openings">Pick an opening</LinkButton>}><b className="font-display">Nothing to review yet.</b><br />Finish a unit first. Every position you learn comes back here just before you would forget it.</Notice>;
  if (!q.data.reps.length) return <Notice mood="sleep" action={<><LinkButton variant="secondary" href="/openings">Learn something new</LinkButton><Button onClick={() => load(true)}>Practise anyway</Button></>}><b className="font-display">All caught up.</b><br />You know {q.data.known} positions and none are due. Want to work on the weakest ones?</Notice>;
  return <Session key={`${extra}${round}`} data={q.data} load={load} />;
}

function Session({ data, load }: { data: Due; load: (extra: boolean) => void }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [plan] = useState(() => reviewPlan(data.reps));
  const [stats, setStats] = useState<Stats | null>(null);
  const finish = (s: Stats) => {
    setStats(s);
    for (const x of [utils.openings.list, utils.openings.course, utils.progress.summary]) void x.invalidate();
  };
  if (!stats) return <Trainer plan={plan} replies={data.replies} positions={data.positions} backHref="/" backLabel="Leave the review" onFinish={finish} />;
  const more = Math.max(0, data.total - data.cards);
  const accuracy = stats.correct / Math.max(1, stats.total);
  const primary = more ? () => load(false) : () => router.push("/");
  return (
    <Result mood="cheer" party={accuracy >= 0.95} title={accuracy >= 0.95 ? "Not a grain out of place" : "Review done"}
      facts={[{ label: "Positions", value: String(data.cards) }, { label: "Right first time", value: `${Math.round(accuracy * 100)}%` }, { label: "Still due", value: String(more) }]} onPrimary={primary}>
      {stats.missed.length > 0 && <p className="text-ink2">Slipped: <b className="text-ink">{[...new Set(stats.missed)].slice(0, 6).join(", ")}</b>. You will see them again soon.</p>}
      <Button size="lg" onClick={primary}>{more ? "Keep going" : "Back to today"}</Button>
      {!more && <Button variant="secondary" onClick={() => load(true)}>Practise the weakest</Button>}
    </Result>
  );
}
