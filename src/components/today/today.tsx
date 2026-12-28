"use client";
import { ArrowRight, Check, Flame, Map as MapIcon, Puzzle, Repeat2, Swords, Target, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, Card, Chip, LinkButton, Progress, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { buildPlan, greeting, type PlanStep } from "./plan";

const ICONS: Record<PlanStep["id"], LucideIcon> = { reviews: Repeat2, unit: MapIcon, puzzles: Puzzle, mistakes: Target, game: Swords };
/** Always re-read: the user comes back here right after finishing a step. */
const FRESH = { staleTime: 0, refetchOnMount: "always" } as const;

export function Today() {
  const router = useRouter();
  const { onboarded, name } = useSettings();
  // While hydrating, the hook still returns the defaults. The store itself already has the real settings.
  useEffect(() => { if (!useSettings.getState().onboarded) router.replace("/welcome"); }, [onboarded, router]);
  const facts = api.progress.today.useQuery(undefined, FRESH);
  const sum = api.progress.summary.useQuery(undefined, FRESH);
  const next = api.openings.continueUnit.useQuery(undefined, FRESH);
  const list = api.openings.list.useQuery(undefined, FRESH);
  if (!onboarded) return null;

  const error = facts.error ?? sum.error;
  if (error) return <div className="mx-auto max-w-xl p-10"><ShushiSays mood="sad">I could not read your progress. {error.message}<div className="mt-3"><Button size="sm" onClick={() => { void facts.refetch(); void sum.refetch(); }}>Try again</Button></div></ShushiSays></div>;
  if (!facts.data || !sum.data || next.isLoading) return <div className="h-full grid place-items-center"><Spinner /></div>;

  const active = list.data?.filter((c) => c.active) ?? [];
  const plan = buildPlan(facts.data, next.data ?? null, !list.data || active.length > 0);
  const todo = plan.find((s) => !s.done);
  const started = plan.some((s) => s.progress > 0);
  const hello = greeting({ ...sum.data, name, lastDay: facts.data.lastDay, today: facts.data.today, hour: new Date().getHours(), planDone: !todo });

  return (
    <div className="mx-auto w-full max-w-[1120px] px-8 py-7 grid grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
      <div className="flex flex-col gap-5">
        <ShushiSays mood={hello.mood} size={112}>
          <h1 className="text-2xl font-black leading-tight">{hello.title}</h1>
          <p className="text-ink2 mt-1">{hello.text}</p>
        </ShushiSays>
        <Card className="p-6">
          <div className="flex items-center gap-4 mb-4">
            <div><h2 className="text-lg font-black">Today&apos;s plan</h2><p className="text-sm text-ink2">{plan.filter((s) => s.done).length} of {plan.length} done</p></div>
            {todo
              ? <LinkButton size="lg" className="ml-auto min-w-40" href={todo.href}>{started ? "Continue" : "Start"}<ArrowRight className="size-5" /></LinkButton>
              : <LinkButton size="lg" variant="secondary" className="ml-auto" href="/puzzles">A few more puzzles</LinkButton>}
          </div>
          <ol className="flex flex-col">
            {plan.map((s, i) => {
              const Icon = ICONS[s.id];
              const now = s === todo;
              return (
                <motion.li key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative">
                  {i > 0 && <span aria-hidden className={cn("absolute left-[31px] -top-2 h-4 w-1 rounded-full", plan[i - 1]!.done ? "bg-good" : "bg-line")} />}
                  <Link href={s.href} className={cn("flex items-center gap-4 rounded-2xl p-2.5 transition-colors hover:bg-bg", now && "bg-accent-soft hover:bg-accent-soft")}>
                    <span className={cn("grid place-items-center size-11 shrink-0 rounded-2xl", s.done ? "bg-good-soft text-good" : now ? "bg-accent text-accent-ink shadow-[0_3px_0_var(--accent-deep)]" : "bg-bg text-ink2 border border-line")}>
                      {s.done ? <Check className="size-6" strokeWidth={3} /> : <Icon className="size-5" />}
                    </span>
                    <span className="flex-1 min-w-0"><span className="block font-display font-extrabold text-base truncate">{s.title}</span><span className="block text-sm text-ink2 truncate">{s.detail}</span></span>
                    {s.done ? <span className="sr-only">Done</span> : s.progress > 0 && <Progress value={s.progress} label={s.title} className="w-24 h-2.5 shrink-0" />}
                  </Link>
                </motion.li>
              );
            })}
          </ol>
        </Card>
      </div>

      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-5">
          <div className="flex items-center gap-5">
            <GoalRing xp={sum.data.todayXp} goal={sum.data.dailyXp} />
            <div>
              <div className="flex items-center gap-1.5 font-display font-black text-2xl"><Flame className={cn("size-6", sum.data.streak ? "text-accent" : "text-ink3")} fill={sum.data.streak ? "currentColor" : "none"} />{sum.data.streak}</div>
              <div className="text-sm text-ink2">day streak</div>
            </div>
          </div>
          <ul aria-label="This week" className="grid grid-cols-7">
            {facts.data.week.map((d) => {
              const isToday = d.day === facts.data.today;
              return (
                <li key={d.day} title={`${d.xp} XP`} className="flex flex-col items-center gap-1.5 text-xs font-semibold text-ink2">
                  <span className={cn(isToday && "text-accent font-bold")}>{new Date(`${d.day}T12:00`).toLocaleDateString("en", { weekday: "short" }).slice(0, 2)}</span>
                  <span className={cn("grid place-items-center size-8 rounded-full", d.active ? "bg-accent text-accent-ink" : isToday ? "border-2 border-dashed border-accent" : "bg-bg border border-line")}>
                    {d.active ? <Flame className="size-4" fill="currentColor" aria-label="Practised" /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center mb-3"><h2 className="font-black text-lg">My openings</h2><Link href="/openings" className="ml-auto text-sm font-semibold text-accent hover:underline">All</Link></div>
          {list.error ? <p className="text-bad text-sm">The openings could not be loaded.</p>
            : !list.data ? <Spinner />
            : !active.length ? <p className="text-sm text-ink2">No openings on your path yet. <Link href="/openings" className="font-semibold text-accent">Pick one</Link> and it shows up here.</p>
            : (
              <ul className="flex flex-col gap-1 -mx-2">
                {active.map((c) => (
                  <li key={c.slug}><Link href={`/openings/${c.slug}`} className="block rounded-xl p-2 hover:bg-bg">
                    <span className="flex items-center gap-2 mb-1.5"><span className="font-semibold truncate">{c.name}</span>{c.due > 0 && <Chip tone="accent" className="ml-auto">{c.due} due</Chip>}<span className={cn("text-xs text-ink2 tabular-nums", !c.due && "ml-auto")}>{c.unitsDone}/{c.units}</span></span>
                    <Progress value={c.unitsDone / Math.max(1, c.units)} label={`${c.name}, units finished`} className="h-2" />
                  </Link></li>
                ))}
              </ul>
            )}
        </Card>
      </div>
    </div>
  );
}

function GoalRing({ xp, goal }: { xp: number; goal: number }) {
  const r = 44, c = 2 * Math.PI * r, v = Math.min(1, xp / goal);
  return (
    <div role="img" aria-label={`${xp} of ${goal} XP today`} className="relative size-28 shrink-0">
      <svg viewBox="0 0 108 108" className="size-full -rotate-90">
        <circle cx="54" cy="54" r={r} fill="none" stroke="var(--line)" strokeWidth="11" />
        <motion.circle cx="54" cy="54" r={r} fill="none" stroke={v >= 1 ? "var(--good)" : "var(--accent)"} strokeWidth="11" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ duration: 0.8, ease: "easeOut" }} opacity={v > 0 ? 1 : 0} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center leading-tight"><span className="font-display font-black text-2xl tabular-nums">{xp}</span><span className="text-xs text-ink2">of {goal} XP</span></div>
    </div>
  );
}
