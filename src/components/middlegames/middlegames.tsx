"use client";
import { ArrowLeftRight, Check, Columns3, Crosshair, Crown, Flag, GitFork, Lightbulb, LocateFixed, Pin, Shield, Swords, TriangleRight, Unlink, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Board } from "@/components/board/board";
import { ShushiSays } from "@/components/mascot/shushi";
import { Card, LinkButton, Page, Spinner } from "@/components/ui";
import { LESSONS } from "@/content/middlegames";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import { playHref } from "./plan-quiz";

const ICONS: Record<string, LucideIcon> = { "loose-pieces": Unlink, forks: GitFork, pins: Pin, "attack-the-king": Crosshair, "king-safety": Shield, outposts: LocateFixed, "open-files": Columns3, bishops: TriangleRight, "pawn-breaks": Swords, "trade-when-ahead": ArrowLeftRight, "into-the-endgame": Crown };

export function Middlegames() {
  const { data, error } = api.progress.middlegames.useQuery();
  const done = new Set(data?.lessonsDone);
  const next = data && LESSONS.find((l) => !done.has(l.slug));
  return (
    <Page title="Middlegames" subtitle="What to do when the opening is over.">
      <section aria-labelledby="plans" className="mb-10">
        <h2 id="plans" className="text-xl font-black mb-3">Plans from your openings</h2>
        {error ? <ShushiSays mood="sad" size={64}>The plans could not be loaded. {error.message}</ShushiSays>
          : !data ? <Spinner />
          : !data.plans.length ? <ShushiSays mood="think" size={72}>Your plans come from the openings on your path. <Link href="/openings" className="font-semibold text-accent">Pick an opening</Link> and I will show you where it leads.</ShushiSays>
          : (
            <div className="flex flex-col gap-4">
              {data.plans.map((p) => (
                <Card key={p.slug} className="flex gap-6">
                  <Board drawable={false} className="w-[250px] shrink-0 self-start" fen={p.fen} orientation={p.side} lastMove={p.lastMove} />
                  <div className="flex-1 min-w-0 flex flex-col gap-3">
                    <h3 className="text-lg font-black">{p.name}</h3>
                    <ul className="flex flex-col gap-1.5">{p.plans.map((x) => <li key={x} className="flex gap-2.5"><Flag className="size-4 mt-1 shrink-0 text-accent" />{x}</li>)}</ul>
                    <p className="text-sm text-ink2"><b className="text-ink">Pawn structure.</b> {p.pawnStructure}</p>
                    <div className="flex gap-2 mt-auto pt-1"><LinkButton href={`/middlegames/plan/${p.slug}`}><Lightbulb className="size-4" />Quiz me</LinkButton><LinkButton variant="secondary" href={playHref(p.fen, p.side, p.name)}><Swords className="size-4" />Play it out</LinkButton></div>
                  </div>
                </Card>
              ))}
            </div>
          )}
      </section>
      <section aria-labelledby="ideas">
        <h2 id="ideas" className="text-xl font-black">Ideas that win games at your level</h2>
        <p className="text-ink2 mb-4">{done.size} of {LESSONS.length} learned. A short idea, a position to solve, then puzzles.</p>
        <ol className="relative grid grid-cols-2 gap-3">
          {LESSONS.map((l, i) => {
            const Icon = ICONS[l.slug] ?? Lightbulb;
            const ok = done.has(l.slug), now = l === next;
            return (
              <li key={l.slug}>
                <Link href={`/middlegames/lesson/${l.slug}`} className={cn("flex items-center gap-4 rounded-3xl border p-3.5 bg-raised transition-transform hover:-translate-y-0.5", now ? "border-accent bg-accent-soft" : "border-line")}>
                  <span className={cn("grid place-items-center size-13 shrink-0 rounded-full border-b-4", ok ? "bg-good-soft text-good border-good" : now ? "bg-accent text-accent-ink border-accent-deep" : "bg-bg text-ink2 border-line")}>{ok ? <Check className="size-6" strokeWidth={3} /> : <Icon className="size-6" />}</span>
                  <span className="min-w-0"><span className="block font-display font-extrabold text-base">{i + 1}. {l.title}</span><span className="block text-sm text-ink2">{l.goal}</span></span>
                  {ok && <span className="sr-only">Learned</span>}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </Page>
  );
}
