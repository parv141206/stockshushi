"use client";
import type { inferRouterOutputs } from "@trpc/server";
import { ChevronRight, Download, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Shushi, ShushiSays } from "@/components/mascot/shushi";
import { ContextSidebar } from "@/components/shell/app-shell";
import { Button, Card, Chip, LinkButton, Page, Progress, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import type { AppRouter } from "@/server/api/root";
import { formatDate, OUTCOME, outcomeOf, sourceName } from "./format";
import { ImportPanel } from "./import-panel";
import { download } from "./share-pgn";
import { startReviews, stopReviews, useRunner } from "./review-runner";

type Row = inferRouterOutputs<AppRouter>["games"]["list"][number];
const ALL = { side: "all", result: "all", review: "all", speed: "all" };
type Filters = typeof ALL;
const GROUPS: { key: keyof Filters; title: string; options: [string, string][] }[] = [
  { key: "review", title: "Review", options: [["all", "All games"], ["todo", "Not reviewed"], ["done", "Reviewed"]] },
  { key: "side", title: "My side", options: [["all", "Both"], ["white", "White"], ["black", "Black"]] },
  { key: "result", title: "Result", options: [["all", "Any"], ["win", "Won"], ["loss", "Lost"], ["draw", "Draw"]] },
];
const matches = (g: Row, f: Filters) =>
  (f.side === "all" || g.myColor === f.side) && (f.result === "all" || outcomeOf(g.result, g.myColor) === f.result) &&
  (f.review === "all" || (f.review === "done") === !!g.reviewedAt) && (f.speed === "all" || g.speed === f.speed);
const PAGE = 40;

export function GamesPage() {
  const utils = api.useUtils();
  const { data, error, isPending, refetch } = api.games.list.useQuery();
  const [f, setF] = useState<Filters>(ALL);
  const [show, setShow] = useState(PAGE);
  const run = useRunner();
  const out = api.games.exportPgn.useMutation({ onSuccess: (r) => download(`stockshushi-games-${new Date().toISOString().slice(0, 10)}.pgn`, r.pgn) });
  const rows = data?.filter((g) => matches(g, f)) ?? [];
  const waiting = data?.filter((g) => !g.reviewedAt && g.id !== run.id && !run.queue.includes(g.id)) ?? [];
  const speeds = [...new Set(data?.map((g) => g.speed).filter((s) => s !== null))];
  const groups = speeds.length > 1 ? [...GROUPS, { key: "speed" as const, title: "Speed", options: [["all", "Any"], ...speeds.map((s) => [s, s[0]!.toUpperCase() + s.slice(1)])] as [string, string][] }] : GROUPS;

  return (
    <Page title="Games" subtitle="Bring your games in. Shushi goes through them and turns mistakes into practice."
      actions={<>
        {!!rows.length && <Button variant="secondary" disabled={out.isPending} title="All games in the list below, as one PGN file" onClick={() => out.mutate({ ids: rows.map((g) => g.id) })}><Download className="size-4" />Export {rows.length} {rows.length === 1 ? "game" : "games"}</Button>}
        {!!waiting.length && <Button onClick={() => startReviews(waiting.map((g) => g.id), utils)}><Sparkles className="size-4" />Review all new ({waiting.length})</Button>}
      </>}>
      {!!data?.length && (
        <ContextSidebar title="Filter games" width={204}>
          {groups.map((g) => (
            <div key={g.key} role="radiogroup" aria-label={g.title} className="mb-4">
              <div className="px-3 pb-1 text-xs font-semibold text-ink3">{g.title}</div>
              {g.options.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={f[g.key] === value} onClick={() => { setF({ ...f, [g.key]: value }); setShow(PAGE); }}
                  className={cn("w-full h-8 px-3 flex items-center rounded-xl text-sm text-left", f[g.key] === value ? "bg-accent-soft font-semibold" : "text-ink2 hover:bg-bg hover:text-ink")}>
                  {label}<span className="ml-auto text-xs tabular-nums text-ink3">{data.filter((x) => matches(x, { ...f, [g.key]: value })).length}</span>
                </button>
              ))}
            </div>
          ))}
        </ContextSidebar>
      )}
      <ImportPanel />
      {out.isError && <p role="alert" className="mt-3 text-sm text-bad">The export failed. {out.error.message}</p>}
      {run.id && <QueueCard rows={data ?? []} />}
      {isPending ? <div className="py-20 grid place-items-center"><Spinner label="Loading games" /></div>
        : error ? <div className="py-12 grid justify-items-center gap-4"><ShushiSays mood="sad">I could not load your games. {error.message}</ShushiSays><Button onClick={() => void refetch()}>Try again</Button></div>
        : !data.length ? <Empty />
        : !rows.length ? <div className="py-16 grid justify-items-center gap-4 text-ink2">No games match these filters.<Button variant="secondary" onClick={() => setF(ALL)}>Clear filters</Button></div>
        : (
          <Card className="mt-4 p-2">
            <ul>{rows.slice(0, show).map((g) => <GameRow key={g.id} g={g} state={run.id === g.id ? "running" : run.queue.includes(g.id) ? "queued" : run.errors[g.id] ? "failed" : null} onReview={() => startReviews([g.id], utils)} />)}</ul>
            {rows.length > show && <div className="p-3 grid place-items-center"><Button variant="secondary" size="sm" onClick={() => setShow(show + PAGE)}>Show more ({rows.length - show} left)</Button></div>}
          </Card>
        )}
    </Page>
  );
}

function GameRow({ g, state, onReview }: { g: Row; state: "running" | "queued" | "failed" | null; onReview: () => void }) {
  const out = OUTCOME[outcomeOf(g.result, g.myColor)];
  const white = g.myColor === "white";
  const [mine, theirs] = white ? [g.whiteElo, g.blackElo] : [g.blackElo, g.whiteElo];
  return (
    <li className="relative flex items-center gap-3 rounded-2xl px-3 h-[3.75rem] hover:bg-bg [&+&]:mt-0.5">
      <Chip tone={out.tone} className="w-12 justify-center shrink-0">{out.label}</Chip>
      <span title={`You had ${g.myColor}`} aria-label={`You had ${g.myColor}`} className={cn("size-4 rounded-md border border-ink3 shrink-0", white ? "bg-[#fbf8f2]" : "bg-[#3a3532]")} />
      <Link href={`/games/${g.id}`} className="flex-1 min-w-0 after:absolute after:inset-0 after:rounded-2xl">
        <span className="block truncate font-bold">{white ? g.black : g.white}{theirs && <span className="ml-1.5 font-normal text-ink2 tabular-nums">{theirs}</span>}</span>
        <span className="block truncate text-sm text-ink2">{g.opening ?? "Opening not named"}</span>
      </Link>
      <span className="w-32 shrink-0 text-right text-sm text-ink2"><span className="block">{formatDate(g.playedAt)}</span><span className="block text-xs">{[g.speed, mine ? `you ${mine}` : sourceName(g.source)].filter(Boolean).join(" · ")}</span></span>
      <span className="w-28 shrink-0 flex justify-end">
        {state === "running" ? <Spinner label="Reviewing" /> : state === "queued" ? <Chip>Waiting</Chip>
          : g.accuracy !== null ? <span className="text-right"><span className="block font-display font-black text-lg leading-tight tabular-nums">{Math.round(g.accuracy)}%</span><span className="block text-xs text-ink2">accuracy</span></span>
          : <Button size="sm" variant="secondary" className="relative z-10" onClick={onReview}>{state === "failed" ? "Try again" : "Review"}</Button>}
      </span>
      <ChevronRight className="size-4 text-ink3 shrink-0" />
    </li>
  );
}

function QueueCard({ rows }: { rows: Row[] }) {
  const run = useRunner();
  const g = rows.find((x) => x.id === run.id);
  return (
    <Card className="mt-4 p-4 flex items-center gap-4">
      <Shushi mood="think" size={52} />
      <div className="flex-1 min-w-0">
        <p className="font-semibold truncate">Reviewing {g ? `${g.white} vs ${g.black}` : "your game"}<span className="ml-2 font-normal text-ink2">game {run.finished + 1} of {run.finished + 1 + run.queue.length}</span></p>
        <Progress className="mt-2" label="Review progress" value={run.total ? run.done / run.total : 0} />
      </div>
      <Button size="sm" variant="ghost" onClick={stopReviews}><X className="size-4" />Stop</Button>
    </Card>
  );
}

function Empty() {
  return (
    <div className="mt-10 grid justify-items-center gap-5 text-center">
      <Shushi mood="sleep" size={150} />
      <div><h2 className="text-xl font-black">Play a few games, then come back</h2><p className="mt-1 text-ink2 max-w-md">New account, clean slate. Put your username in above when you have some games, or start right here with a sparring partner at your level.</p></div>
      <div className="flex gap-3"><LinkButton href="/play">Play a game here</LinkButton><a href="https://www.chess.com/play/online" target="_blank" rel="noreferrer" className="inline-flex items-center h-10 px-4 rounded-2xl font-display font-extrabold text-ink2 hover:bg-accent-soft">Open chess.com</a></div>
    </div>
  );
}
