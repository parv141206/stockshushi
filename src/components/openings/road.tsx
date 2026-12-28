"use client";
import { ArrowLeftRight, BookOpen, Crown, ExternalLink, GitBranch, Lock, Trash2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { Shushi } from "@/components/mascot/shushi";
import { ContextSidebar } from "@/components/shell/app-shell";
import { Button, Card, Chip, LinkButton, Progress, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import type { AppRouter } from "@/server/api/root";
import { Dots, LEVEL, PathButton } from "./catalog";
import { Stars } from "./result";
import { Notice } from "./unit-session";

type CourseData = inferRouterOutputs<AppRouter>["openings"]["course"];
type Unit = CourseData["path"][number];
const ICON = { learn: BookOpen, branch: GitBranch, trap: Zap, boss: Crown };
const TYPE = { learn: "Main ideas", branch: "Their other tries", trap: "Trap", boss: "Boss: everything mixed" };

export function Road({ slug }: { slug: string }) {
  const q = api.openings.course.useQuery({ slug });
  if (q.isPending) return <div className="h-full grid place-items-center"><Spinner /></div>;
  if (q.isError) return <Notice mood="sad" action={<><LinkButton variant="secondary" href="/openings">All openings</LinkButton><Button onClick={() => void q.refetch()}>Try again</Button></>}>{q.error.message}</Notice>;
  return <CourseRoad c={q.data} />;
}

const sectionsOf = (units: Unit[]) => {
  const out: { name: string; units: Unit[] }[] = [];
  for (const u of units) {
    const s = out.find((x) => x.name === u.section);
    if (s) s.units.push(u); else out.push({ name: u.section, units: [u] });
  }
  return out;
};

function CourseRoad({ c }: { c: CourseData }) {
  const sections = sectionsOf(c.path);
  const [asking, setAsking] = useState<string | null>(null);
  const here = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Bring the current unit into view, but leave the top of the road alone when it is already there.
    const box = scroller.current, el = here.current;
    if (!box || !el) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top > box.clientHeight - 200) box.scrollTop = top - box.clientHeight / 2;
  }, [c.slug]);
  let n = 0;
  return (
    <div className="h-full flex min-h-0">
      <ContextSidebar title={<Link href={`/openings/${c.slug}`} className="truncate">{c.name}</Link>} width={248}>
        {sections.map((s) => (
          <div key={s.name} className="mb-4">
            <div className="px-2 pb-1 text-xs font-semibold text-ink3">{s.name}</div>
            {s.units.map((u) => {
              const Icon = ICON[u.type];
              return (
                <Link key={u.id} href={`/openings/${c.slug}/${u.id}`} title={u.goal} className={cn("min-h-9 py-1.5 px-2 flex items-center gap-2.5 rounded-xl text-sm hover:bg-bg", u.status === "current" ? "bg-accent-soft font-semibold text-ink" : "text-ink2")}>
                  <Icon className={cn("size-4 shrink-0", u.status !== "locked" && "text-accent")} /><span className="flex-1 leading-snug">{u.title}</span>{u.runs > 0 && <Stars n={u.stars} className="size-3" />}
                </Link>
              );
            })}
          </div>
        ))}
      </ContextSidebar>
      <div ref={scroller} className="flex-1 min-w-0 overflow-y-auto px-6 pb-16">
        <div className="max-w-[520px] mx-auto">
          {sections.map((s) => (
            <section key={s.name} aria-label={s.name}>
              <div className="sticky top-0 z-20 pt-5 pb-2 bg-bg">
                <div className="rounded-2xl bg-accent text-accent-ink px-5 py-3 flex items-center shadow-[0_4px_0_var(--accent-deep)]"><h2 className="text-lg font-black">{s.name}</h2><span className="ml-auto text-sm font-bold tabular-nums">{s.units.filter((u) => u.runs).length} of {s.units.length}</span></div>
              </div>
              <ol className="py-4">
                {s.units.map((u, k) => {
                  const i = n++;
                  return <Node key={u.id} u={u} slug={c.slug} x={wave(i)} nextX={k < s.units.length - 1 ? wave(i + 1) : null} refHere={u.status === "current" ? here : undefined} asking={asking === u.id} setAsking={setAsking} />;
                })}
              </ol>
            </section>
          ))}
          {!c.next && <div className="flex flex-col items-center gap-2 pt-4 text-center"><Shushi mood="cheer" size={110} /><p className="font-display font-extrabold text-lg">Road complete</p><p className="text-ink2">Review keeps it fresh. Redo any unit for more stars.</p></div>}
        </div>
      </div>
      <Side c={c} />
    </div>
  );
}

const ROW = 128;
/** Sideways offset of node i, in px from the centre. */
const wave = (i: number) => Math.round(Math.sin((i * Math.PI) / 3) * 78);

function Node({ u, slug, x, nextX, refHere, asking, setAsking }: { u: Unit; slug: string; x: number; nextX: number | null; refHere?: React.RefObject<HTMLDivElement | null>; asking: boolean; setAsking: (id: string | null) => void }) {
  const router = useRouter();
  const Icon = u.status === "locked" && u.type !== "boss" ? Lock : ICON[u.type];
  const boss = u.type === "boss";
  const href = `/openings/${slug}/${u.id}`;
  const size = boss ? 84 : 70;
  const open = u.status !== "locked";
  // Text sits on the roomier side of the curve, Shushi on the other.
  const right = x <= 0;
  useEffect(() => {
    if (!asking) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setAsking(null);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [asking, setAsking]);
  return (
    <li className="relative" style={{ height: ROW }}>
      {nextX !== null && (
        <svg aria-hidden className="absolute left-1/2 overflow-visible" style={{ top: ROW / 2 }} width="1" height={ROW}>
          <path d={`M${x} 0C${x} ${ROW / 2} ${nextX} ${ROW / 2} ${nextX} ${ROW}`} fill="none" stroke={u.runs ? "var(--accent)" : "var(--line)"} strokeWidth="10" strokeLinecap="round" strokeDasharray={u.runs ? undefined : "1 20"} />
        </svg>
      )}
      <div ref={refHere} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `calc(50% + ${x}px)`, width: size, height: size }}>
        {u.status === "current" && <span aria-hidden className="absolute -inset-2.5 rounded-full border-4 border-accent opacity-40 animate-pulse" />}
        <button type="button" aria-label={`${u.title}. ${TYPE[u.type]}. ${u.runs ? `${u.stars} of 3 stars` : open ? "Up next" : "Not reached yet"}`} aria-expanded={open ? undefined : asking}
          onClick={() => (open ? router.push(href) : setAsking(asking ? null : u.id))}
          className={cn("relative size-full grid place-items-center transition-transform active:translate-y-1", boss ? "rounded-[28px]" : "rounded-full",
            open ? "bg-accent text-accent-ink shadow-[0_7px_0_var(--accent-deep)] hover:brightness-105" : "bg-raised text-ink3 border-2 border-line shadow-[0_6px_0_var(--line)] hover:text-ink2")}>
          <Icon className={boss ? "size-9" : "size-7"} strokeWidth={2.4} />
        </button>
      </div>
      {u.status === "current" && (
        <div className="absolute top-1/2 -translate-y-1/2" style={right ? { right: `calc(50% - ${x - size / 2 - 24}px)` } : { left: `calc(50% + ${x + size / 2 + 24}px)` }}><Shushi size={78} /></div>
      )}
      <div className={cn("absolute top-1/2 -translate-y-1/2 w-[168px]", right ? "text-left" : "text-right")} style={right ? { left: `calc(50% + ${x + size / 2 + 18}px)` } : { right: `calc(50% - ${x - size / 2 - 18}px)` }}>
        {asking ? (
          <div className="relative z-10 rounded-2xl border border-line bg-raised shadow-lift p-3 text-left">
            <p className="font-display font-extrabold">Skip ahead?</p><p className="text-sm text-ink2 mb-2">You can always come back for the rest.</p>
            <div className="flex gap-1.5"><LinkButton size="sm" href={href}>Jump in</LinkButton><Button size="sm" variant="ghost" onClick={() => setAsking(null)}>No</Button></div>
          </div>
        ) : (
          <div className={cn(!open && "opacity-70")}>
            <p className="font-display font-extrabold leading-snug">{u.title}</p>
            {u.runs ? <Stars n={u.stars} className="size-4 mt-0.5" /> : <p className="text-xs text-ink2 mt-0.5 line-clamp-2">{u.goal}</p>}
          </div>
        )}
      </div>
    </li>
  );
}

function Side({ c }: { c: CourseData }) {
  const utils = api.useUtils();
  const remove = api.openings.removeLine.useMutation({ onSuccess: () => { void utils.openings.invalidate(); void utils.progress.summary.invalidate(); } });
  const h = "text-base font-black mb-1.5";
  return (
    <aside aria-label="About this course" className="w-[320px] shrink-0 overflow-y-auto border-l border-line bg-panel/60 p-5 flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-black leading-tight">{c.name}</h1>
        <p className="text-ink2 mt-1">{c.tagline}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-3 items-center"><Chip tone="accent">You play {c.side === "white" ? "White" : "Black"}</Chip><Chip>{LEVEL[c.level]}</Chip><Dots label="Theory" n={c.theoryLoad} /><Dots label="Sharpness" n={c.sharpness} /></div>
        <div className="mt-4 flex flex-wrap gap-2">
          {c.next && <LinkButton href={`/openings/${c.slug}/${c.next.id}`}>{c.unitsDone ? "Continue" : "Start"}</LinkButton>}
          <PathButton slug={c.slug} size="md" />
        </div>
      </div>
      <Card className="p-4">
        <div className="flex items-baseline justify-between"><h2 className="font-black">Mastery</h2><span className="font-display font-black text-xl tabular-nums">{Math.round(c.mastery * 100)}%</span></div>
        <Progress value={c.mastery} label="Mastery" className="mt-2" />
        <p className="text-sm text-ink2 mt-2">{c.learned} of {c.positions} positions met{c.due > 0 && <>, <Link href="/review" className="font-semibold text-accent underline underline-offset-2">{c.due} due now</Link></>}. It fills up as they stick in memory.</p>
      </Card>
      {c.mirror && (
        <Link href={`/openings/${c.mirror.slug}`} className="rounded-2xl border border-line bg-raised p-4 flex gap-3 hover:shadow-soft"><ArrowLeftRight className="size-5 mt-0.5 text-accent shrink-0" /><span><span className="block text-sm text-ink2">The other side</span><b className="font-display">{c.mirror.name}</b><span className="block text-sm text-ink2">{c.mirror.tagline}</span></span></Link>
      )}
      <section><h2 className={h}>What it is about</h2><p className="text-ink2 leading-relaxed">{c.about}</p></section>
      <section><h2 className={h}>Your plans</h2><ul className="flex flex-col gap-2 text-ink2">{c.plans.map((p) => <li key={p} className="flex gap-2.5"><span className="mt-2 size-1.5 rounded-full bg-accent shrink-0" /><span>{p}</span></li>)}</ul></section>
      <section><h2 className={h}>Pawn structure</h2><p className="text-ink2 leading-relaxed">{c.pawnStructure}</p></section>
      {c.custom.length > 0 && (
        <section>
          <h2 className={h}>My branches</h2>
          <ul className="flex flex-col gap-2">{c.custom.map((l) => (
            <li key={l.id} className="rounded-xl border border-line bg-raised p-3 flex gap-2 items-start"><span className="min-w-0 flex-1"><b className="block text-sm">{l.name}</b><span className="block text-xs text-ink2">{l.san.join(" ")}</span></span>
              <button type="button" aria-label={`Remove ${l.name}`} title="Remove this branch and its cards" disabled={remove.isPending} onClick={() => remove.mutate({ id: l.id })} className="size-8 grid place-items-center rounded-lg text-ink3 hover:text-bad hover:bg-bad-soft"><Trash2 className="size-4" /></button></li>
          ))}</ul>
          {remove.isError && <p role="alert" className="text-sm text-bad mt-2">I could not remove that one. Try again.</p>}
        </section>
      )}
      {c.resources.length > 0 && <section><h2 className={h}>Watch and read</h2><ul className="flex flex-col gap-1.5">{c.resources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="inline-flex gap-2 text-sm font-semibold hover:text-accent"><ExternalLink className="size-4 mt-0.5 shrink-0 text-ink3" />{x.title}</a></li>)}</ul></section>}
    </aside>
  );
}
