"use client";
import { themeName } from "@/components/puzzles/themes";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, Card, LinkButton, Page, Spinner } from "@/components/ui";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { Bars, Heatmap, LineChart } from "./charts";

const KINDS: Record<string, string> = { opening: "Openings", puzzle: "Puzzles", mistake: "My mistakes", middlegame: "Middlegames" };
/** Fewer tries than this say more about luck than about skill. */
const MIN_TRIES = 5;
const day = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "short" });
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** "hangingPiece" to "Hanging piece" */
const words = (key: string) => { const s = key.replace(/([A-Z0-9]+)/g, " $1").toLowerCase().trim(); return s[0]!.toUpperCase() + s.slice(1); };
/** At most 120 points, always with the newest one. */
const thin = <T,>(a: T[]) => { const step = Math.ceil(a.length / 120); return a.filter((_, i) => (a.length - 1 - i) % step === 0); };

export function Stats() {
  const goal = useSettings((s) => s.dailyXp);
  const history = api.progress.history.useQuery();
  const stats = api.progress.stats.useQuery();
  const sum = api.progress.summary.useQuery();
  const courses = api.openings.list.useQuery();
  const error = history.error ?? stats.error ?? sum.error;
  if (error) return <Page title="Progress"><ShushiSays mood="sad">Your numbers could not be read. {error.message}<div className="mt-3"><Button size="sm" onClick={() => { void history.refetch(); void stats.refetch(); void sum.refetch(); }}>Try again</Button></div></ShushiSays></Page>;
  if (!history.data || !stats.data || !sum.data) return <Page title="Progress"><Spinner /></Page>;

  const xp = new Map<string, number>();
  const kinds = new Map<string, { right: number; of: number }>();
  for (const h of history.data) {
    xp.set(h.day, (xp.get(h.day) ?? 0) + h.xp);
    const k = kinds.get(h.kind) ?? { right: 0, of: 0 };
    kinds.set(h.kind, { right: k.right + h.correct, of: k.of + h.graded });
  }
  const { ratings, games } = stats.data;
  const themes = stats.data.themes.filter((t) => t.tried >= MIN_TRIES).sort((a, b) => a.solved / a.tried - b.solved / b.tried).slice(0, 6);
  const met = (courses.data ?? []).filter((c) => c.active || c.learned > 0);
  const slips = stats.data.phases.reduce((a, p) => a + p.n, 0);
  const tiles = [["Day streak", sum.data.streak], ["Total XP", sum.data.totalXp.toLocaleString("en")], ["Active days", xp.size], ["Puzzles tried", ratings.length]] as const;

  return (
    <Page title="Progress" subtitle="Everything here comes from your own training.">
      <div className="grid grid-cols-2 gap-5">
        <dl className="col-span-2 grid grid-cols-4 gap-5">{tiles.map(([k, v]) => <Card key={k} className="py-4"><dd className="font-display font-black text-3xl">{v}</dd><dt className="text-sm text-ink2">{k}</dt></Card>)}</dl>
        <Panel title="Your year" className="col-span-2"><Heatmap xp={xp} goal={goal} />{!xp.size && <p className="text-sm text-ink2 mt-2">Blank for now. Your first finished exercise colours in today.</p>}</Panel>

        <Panel title="Puzzle rating" note="On the Lichess puzzle scale, which runs higher than chess.com ratings.">
          {ratings.length > 1 ? <LineChart name="Puzzle rating" points={thin(ratings).map((r) => ({ label: day(r.at), value: r.rating }))} />
            : <Empty href="/puzzles" action="Solve puzzles">The line starts after your second puzzle.</Empty>}
        </Panel>
        <Panel title="Game accuracy" note="Reviewed games only, oldest to newest.">
          {games.length > 1 ? <LineChart name="Accuracy per game" range={[Math.min(40, Math.floor(Math.min(...games.map((g) => g.accuracy)) / 10) * 10), 100]} format={(v) => `${Math.round(v)}%`} points={thin(games).map((g) => ({ label: `${g.white} vs ${g.black}, ${day(g.playedAt)}`, axis: day(g.playedAt), value: g.accuracy }))} />
            : games.length === 1 ? <p className="text-ink2"><b className="font-display font-black text-3xl text-ink block">{Math.round(games[0]!.accuracy)}%</b>in your one reviewed game. Review another to see a trend.</p>
            : <Empty href="/games" action="Go to my games">Play or import a game and review it.</Empty>}
        </Panel>

        <Panel title="Right on the first try" note="By kind of exercise, last 12 months.">
          {[...kinds.values()].some((k) => k.of) ? <Bars rows={Object.entries(KINDS).flatMap(([k, label]) => { const v = kinds.get(k); return v?.of ? [{ key: k, label, value: v.right / v.of, text: `${pct(v.right / v.of)} of ${v.of}` }] : []; })} />
            : <Empty href="/" action="See today's plan">No answers to count yet.</Empty>}
        </Panel>
        <Panel title="Opening mastery" note="How firmly each opening sits in memory.">
          {courses.error ? <p className="text-bad text-sm">The openings could not be loaded.</p> : !courses.data ? <Spinner />
            : met.length ? <Bars rows={met.map((c) => ({ key: c.slug, label: <Link className="hover:underline" href={`/openings/${c.slug}`}>{c.name}</Link>, value: c.mastery, text: `${pct(c.mastery)}, ${c.learned} of ${c.positions} positions met` }))} />
            : <Empty href="/openings" action="Pick an opening">No openings on your path yet.</Empty>}
        </Panel>

        <Panel title="Weakest puzzle themes" note={`Last 90 days, themes with at least ${MIN_TRIES} tries.`}>
          {themes.length ? <Bars rows={themes.map((t) => ({ key: t.theme, label: themeName(t.theme) ?? words(t.theme), value: t.solved / t.tried, text: `${t.solved} of ${t.tried} solved`, action: <Link href={`/puzzles?theme=${t.theme}`} className="font-semibold text-accent hover:underline">Practise</Link> }))} />
            : <Empty href="/puzzles" action="Solve puzzles">Not enough puzzles yet to call anything a weakness.</Empty>}
        </Panel>
        <Panel title="Where mistakes happen" note="Bad moves found in your reviewed games.">
          {slips ? <Bars rows={(["opening", "middlegame", "endgame"] as const).map((p) => { const n = stats.data.phases.find((x) => x.phase === p)?.n ?? 0; return { key: p, label: words(p), value: n / slips, text: `${n} (${pct(n / slips)})` }; })} />
            : <Empty href="/games" action="Go to my games">{games.length ? "No mistakes found in your reviewed games. Lovely." : "Review a game to see which phase costs you most."}</Empty>}
        </Panel>
      </div>
    </Page>
  );
}

function Panel({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return <Card className={className}><h2 className="font-black text-lg">{title}</h2>{note && <p className="text-sm text-ink2">{note}</p>}<div className="mt-4">{children}</div></Card>;
}
function Empty({ href, action, children }: { href: string; action: string; children: ReactNode }) {
  return <div className="flex items-center gap-4 rounded-2xl bg-bg p-4 text-ink2"><span className="flex-1">{children}</span><LinkButton size="sm" variant="secondary" href={href}>{action}</LinkButton></div>;
}
