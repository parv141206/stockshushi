"use client";
import type { inferRouterOutputs } from "@trpc/server";
import { ExternalLink, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ClassBadge, CLASSES, classOf } from "@/components/games/class-badge";
import { formatDate, moveNo } from "@/components/games/format";
import { playUci } from "@/components/games/judge";
import { Shushi, ShushiSays } from "@/components/mascot/shushi";
import { Button, Card, Chip, LinkButton, Page, Segmented, Spinner } from "@/components/ui";
import type { MoveClass } from "@/lib/chess/types";
import { api } from "@/lib/trpc";
import type { AppRouter } from "@/server/api/root";
import { MistakeDrill } from "./mistake-drill";

export type Mistake = inferRouterOutputs<AppRouter>["mistakes"]["list"][number];
const KINDS = CLASSES.filter((c) => ["mistake", "miss", "blunder"].includes(c.key));

export function MistakesPage() {
  const utils = api.useUtils();
  const { data, error, isPending, refetch } = api.mistakes.list.useQuery();
  const [phase, setPhase] = useState<"all" | Mistake["phase"]>("all");
  const [kind, setKind] = useState("all");
  const [drill, setDrill] = useState<Mistake[] | null>(null);
  const [starting, setStarting] = useState(false);

  const start = async (ids?: number[]) => {
    setStarting(true);
    try { const q = await utils.mistakes.queue.fetch({ ids }, { staleTime: 0 }); if (q.length) setDrill(q); } finally { setStarting(false); }
  };
  if (drill) return <MistakeDrill items={drill} onExit={() => { setDrill(null); void utils.mistakes.invalidate(); }} />;

  const now = Date.now();
  const rows = data?.filter((m) => (phase === "all" || m.phase === phase) && (kind === "all" || m.kind === kind)) ?? [];
  const due = data?.filter((m) => m.due <= now).length ?? 0;
  return (
    <Page title="My mistakes" subtitle="Positions you got wrong in real games. Fix each one until it sticks."
      actions={!!data?.length && (due ? <Button disabled={starting} onClick={() => void start()}><Play className="size-4" />Drill {due} due</Button> : <Button variant="secondary" disabled={starting || !rows.length} onClick={() => void start(rows.map((m) => m.id))}>Practise these anyway</Button>)}>
      {isPending ? <div className="py-20 grid place-items-center"><Spinner label="Loading mistakes" /></div>
        : error ? <div className="py-12 grid justify-items-center gap-4"><ShushiSays mood="sad">I could not load your mistakes. {error.message}</ShushiSays><Button onClick={() => void refetch()}>Try again</Button></div>
        : !data.length ? (
          <div className="mt-14 grid justify-items-center gap-5 text-center">
            <Shushi mood="happy" size={150} />
            <div><h2 className="text-xl font-black">No mistakes here yet</h2><p className="mt-1 text-ink2 max-w-md">Review a game and I will collect the moves worth fixing. Then we practise them until they are easy.</p></div>
            <LinkButton href="/games">Go to my games</LinkButton>
          </div>
        ) : (
          <>
            {!due && <ShushiSays mood="cheer" size={56} className="mb-4">All caught up. The next one is due {formatDate(Math.min(...data.map((m) => m.due)))}.</ShushiSays>}
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Phase" value={phase} onChange={setPhase} options={[{ value: "all", label: "Any phase" }, { value: "opening", label: "Opening" }, { value: "middlegame", label: "Middlegame" }, { value: "endgame", label: "Endgame" }]} />
              <Segmented label="Kind" value={kind} onChange={setKind} options={[{ value: "all", label: "Any kind" }, ...KINDS.map((k) => ({ value: k.key as string, label: `${k.label}s`.replace("Misss", "Misses") }))]} />
            </div>
            <Card className="mt-4 p-2">
              {!rows.length && <p className="p-6 text-center text-ink2">Nothing of that sort. Good for you.</p>}
              <ul>{rows.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-2xl px-3 py-2 hover:bg-bg">
                  <ClassBadge cls={m.kind as MoveClass} size={24} />
                  <div className="flex-1 min-w-0">
                    <p className="truncate"><b>{moveNo(m.ply)} {playUci(m.fen, m.playedUci)?.san}</b> <span className="text-ink2">{classOf(m.kind as MoveClass).label.toLowerCase()} in the {m.phase}, against {m.myColor === "white" ? m.black : m.white}, {formatDate(m.playedAt)}</span></p>
                    <p className="truncate text-sm text-ink2">{m.explanation}</p>
                  </div>
                  {m.due <= now ? <Chip tone="warn">Due</Chip> : <Chip tone={m.lapses ? "neutral" : "good"}>Next {formatDate(m.due)}</Chip>}
                  <Button size="sm" variant="secondary" disabled={starting} onClick={() => void start([m.id])}>Practise</Button>
                  <Link href={`/games/${m.gameId}?ply=${m.ply}`} aria-label="See it in the game" title="See it in the game" className="size-8 grid place-items-center rounded-xl text-ink2 hover:bg-accent-soft"><ExternalLink className="size-4" /></Link>
                </li>
              ))}</ul>
            </Card>
          </>
        )}
    </Page>
  );
}
