"use client";
import { ArrowLeftRight, Check, Plus } from "lucide-react";
import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import { Board } from "@/components/board/board";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, Card, Chip, LinkButton, Page, Progress, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import type { AppRouter } from "@/server/api/root";

type Item = inferRouterOutputs<AppRouter>["openings"]["list"][number];
export const LEVEL = { starter: "Starter", club: "Club player", advanced: "Advanced" };

export function useOnPath(slug: string) {
  const active = useSettings((s) => s.activeCourses);
  const save = useSaveSettings();
  const utils = api.useUtils();
  const on = active.includes(slug);
  return { on, toggle: () => { save({ activeCourses: on ? active.filter((s) => s !== slug) : [...active, slug] }); void utils.openings.continueUnit.invalidate(); } };
}
export function PathButton({ slug, size = "sm" }: { slug: string; size?: "sm" | "md" }) {
  const { on, toggle } = useOnPath(slug);
  return <Button size={size} variant={on ? "good" : "secondary"} aria-pressed={on} title={on ? "Remove from my path" : "Add to my path"} onClick={toggle}>{on ? <Check className="size-4" /> : <Plus className="size-4" />}{on ? "On my path" : "Add to path"}</Button>;
}
/** Five small dots, e.g. how much there is to memorise. */
export function Dots({ label, n }: { label: string; n: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink2" role="img" aria-label={`${label}: ${n} of 5`}>
      {label}<span className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn("size-1.5 rounded-full", i <= n ? "bg-accent" : "bg-line")} />)}</span>
    </span>
  );
}

export function Catalog() {
  const q = api.openings.list.useQuery();
  return (
    <Page title="Openings" subtitle="Pick a few for each colour. Learn both sides of the ones you meet most.">
      {q.isPending ? <div className="grid place-items-center h-64"><Spinner /></div>
        : q.isError ? <div className="flex flex-col items-start gap-4"><ShushiSays mood="sad">I could not load the courses. {q.error.message}</ShushiSays><Button onClick={() => void q.refetch()}>Try again</Button></div>
        : !q.data.length ? <ShushiSays mood="sleep">There are no courses here yet.</ShushiSays>
        : <div className="flex flex-col gap-10">{(["white", "black"] as const).map((side) => <Group key={side} side={side} items={q.data.filter((c) => c.side === side)} />)}</div>}
    </Page>
  );
}

function Group({ side, items }: { side: "white" | "black"; items: Item[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby={`play-${side}`}>
      <h2 id={`play-${side}`} className="flex items-center gap-2.5 text-xl font-black mb-4">
        <span className={cn("size-5 rounded-full border-2 border-ink", side === "white" ? "bg-[#fff]" : "bg-[#2b2622]")} />You play {side === "white" ? "White" : "Black"}
      </h2>
      <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(400px,1fr))]">{items.map((c) => <CourseCard key={c.slug} c={c} />)}</div>
    </section>
  );
}

function CourseCard({ c }: { c: Item }) {
  const href = `/openings/${c.slug}`;
  return (
    <Card className="p-4 flex flex-col gap-3 transition-shadow hover:shadow-lift">
      <div className="flex gap-4">
        <Link href={href} tabIndex={-1} aria-hidden className="w-[148px] shrink-0 [&_coords]:hidden! [&_*]:cursor-pointer"><Board drawable={false} fen={c.fen} orientation={c.side} /></Link>
        <div className="min-w-0 flex-1 flex flex-col">
          <h3 className="text-lg font-black leading-tight"><Link href={href} className="hover:text-accent">{c.name}</Link></h3>
          <p className="text-sm text-ink2 mt-1 line-clamp-2">{c.tagline}</p>
          <div className="mt-auto pt-2 flex flex-col gap-1.5">
            <div className="flex gap-1.5"><Chip>{LEVEL[c.level]}</Chip>{c.due > 0 && <Chip tone="warn">{c.due} due</Chip>}</div>
            <Dots label="Theory" n={c.theoryLoad} /><Dots label="Sharpness" n={c.sharpness} />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-ink2 tabular-nums"><Progress value={c.unitsDone / Math.max(1, c.units)} label={`${c.name} progress`} className="flex-1 h-2.5" />{c.unitsDone} of {c.units} units</div>
      <div className="flex items-center gap-2">
        <LinkButton size="sm" href={href}>{c.unitsDone === 0 ? "Start" : c.next ? "Continue" : "Practise"}</LinkButton>
        <PathButton slug={c.slug} />
      </div>
      {c.mirror && (
        <Link href={`/openings/${c.mirror.slug}`} className="-mx-4 -mb-4 mt-auto px-4 py-2.5 border-t border-line rounded-b-3xl bg-panel text-sm text-ink2 hover:text-ink flex items-center gap-2">
          <ArrowLeftRight className="size-4 text-accent shrink-0" /><span className="truncate">The other side: <b className="text-ink">{c.mirror.name}</b></span>
        </Link>
      )}
    </Card>
  );
}
