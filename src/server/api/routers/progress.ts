import { and, asc, eq, gte, isNotNull, like, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { lessonBySlug } from "@/content/middlegames";
import { COURSES } from "@/content/openings";
import { toSteps } from "@/lib/chess/course-tree";
import { activity, games, mistakes, openingCards, puzzleAttempts } from "@/server/db/schema";
import { dayKey, logActivity } from "@/server/activity";
import { backupSchema, exportAll, importAll } from "@/server/backup";
import { getSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

const DAY = 86_400_000;
/** Lichess tags that describe length, phase or result rather than an idea to practise. */
const NOT_IDEAS = new Set("short long veryLong oneMove opening middlegame endgame master masterVsMaster superGM crushing advantage equality mate mateIn1 mateIn2 mateIn3 mateIn4 mateIn5".split(" "));

export const progressRouter = router({
  /** Shown in the shell on every page: streak, today's XP and what is due. */
  summary: publicProcedure.query(async ({ ctx }) => {
    const s = await getSettings();
    const days = await ctx.db
      .select({ day: activity.day, xp: sql<number>`sum(${activity.xp})`, n: sql<number>`count(*)` })
      .from(activity)
      .groupBy(activity.day);
    const byDay = new Map(days.map((d) => [d.day, d]));
    // Walk calendar days from noon so a daylight-saving change cannot skip or repeat one.
    const noon = new Date();
    noon.setHours(12, 0, 0, 0);
    const today = dayKey();
    let streak = byDay.has(today) ? 1 : 0;
    for (let i = 1; byDay.has(dayKey(noon.getTime() - i * DAY)); i++) streak++;
    const now = Date.now();
    const due = async (t: typeof openingCards | typeof mistakes) =>
      (await ctx.db.select({ n: sql<number>`count(*)` }).from(t).where(lte(t.due, now)))[0]?.n ?? 0;
    return {
      streak,
      todayXp: byDay.get(today)?.xp ?? 0,
      dailyXp: s.dailyXp,
      totalXp: days.reduce((a, d) => a + d.xp, 0),
      dueOpenings: await due(openingCards),
      dueMistakes: await due(mistakes),
    };
  }),

  /** Raw daily totals per kind for charts. */
  history: publicProcedure.query(({ ctx }) =>
    ctx.db
      .select({
        day: activity.day,
        kind: activity.kind,
        xp: sql<number>`sum(${activity.xp})`,
        n: sql<number>`count(*)`,
        correct: sql<number>`sum(case when ${activity.correct} = 1 then 1 else 0 end)`,
        graded: sql<number>`sum(case when ${activity.correct} is null then 0 else 1 end)`,
      })
      .from(activity)
      .where(and(gte(activity.at, Date.now() - 365 * DAY)))
      .groupBy(activity.day, activity.kind),
  ),

  /** Everything the Today page needs to tick off the daily plan. */
  today: publicProcedure.query(async ({ ctx }) => {
    const now = Date.now();
    const midnight = new Date().setHours(0, 0, 0, 0);
    // Cards answered today come back within minutes while they are being learned. They must not reopen a finished step.
    const drills = async (t: typeof openingCards | typeof mistakes) => {
      const [r] = await ctx.db.select({
        left: sql<number>`coalesce(sum(${t.due} <= ${now} and coalesce(${t.lastReview}, 0) < ${midnight}), 0)`,
        done: sql<number>`coalesce(sum(${t.lastReview} >= ${midnight}), 0)`,
      }).from(t);
      return r!;
    };
    const [n] = await ctx.db.select({
      units: sql<number>`count(distinct case when ${activity.kind} = 'opening' and ${activity.ref} like 'unit|%' then ${activity.ref} end)`,
      puzzles: sql<number>`coalesce(sum(${activity.kind} = 'puzzle'), 0)`,
      games: sql<number>`coalesce(sum(${activity.kind} = 'game'), 0)`,
    }).from(activity).where(eq(activity.day, dayKey()));
    const days = await ctx.db.select({ day: activity.day, xp: sql<number>`sum(${activity.xp})` }).from(activity).groupBy(activity.day).orderBy(asc(activity.day));
    const byDay = new Map(days.map((d) => [d.day, d.xp]));
    const monday = new Date();
    monday.setHours(12, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return {
      reviews: await drills(openingCards),
      mistakes: await drills(mistakes),
      ...n!,
      week: Array.from({ length: 7 }, (_, i) => {
        const day = dayKey(monday.getTime() + i * DAY);
        return { day, active: byDay.has(day), xp: byDay.get(day) ?? 0 };
      }),
      today: dayKey(),
      lastDay: days.filter((d) => d.day < dayKey()).at(-1)?.day ?? null,
    };
  }),

  stats: publicProcedure.query(async ({ ctx }) => {
    const attempts = await ctx.db
      .select({ at: puzzleAttempts.at, rating: puzzleAttempts.ratingAfter, themes: puzzleAttempts.themes, correct: puzzleAttempts.correct })
      .from(puzzleAttempts).orderBy(asc(puzzleAttempts.at));
    const themes = new Map<string, { tried: number; solved: number }>();
    for (const a of attempts.filter((x) => x.at > Date.now() - 90 * DAY)) {
      for (const t of new Set(a.themes.split(/[\s,]+/))) {
        if (!t || NOT_IDEAS.has(t)) continue;
        const e = themes.get(t) ?? { tried: 0, solved: 0 };
        themes.set(t, { tried: e.tried + 1, solved: e.solved + (a.correct ? 1 : 0) });
      }
    }
    const reviewed = await ctx.db.select({
      id: games.id, playedAt: games.playedAt, white: games.white, black: games.black, myColor: games.myColor, result: games.result,
      accuracy: sql<number>`json_extract(${games.review}, '$.accuracy.' || ${games.myColor})`,
    }).from(games).where(isNotNull(games.reviewedAt)).orderBy(asc(games.playedAt));
    return {
      ratings: attempts.map((a) => ({ at: a.at, rating: a.rating })),
      themes: [...themes].map(([theme, v]) => ({ theme, ...v })),
      games: reviewed,
      phases: await ctx.db.select({ phase: mistakes.phase, n: sql<number>`count(*)` }).from(mistakes).groupBy(mistakes.phase),
    };
  }),

  middlegames: publicProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.selectDistinct({ ref: activity.ref }).from(activity).where(and(eq(activity.kind, "middlegame"), like(activity.ref, "lesson|%")));
    const { activeCourses } = await getSettings();
    const plans = COURSES.filter((c) => activeCourses.includes(c.slug)).flatMap((c) => {
      const line = c.units.flatMap((u) => u.lines).find((l) => l.id === c.tabiya);
      const last = line && toSteps(line.moves.trim().split(/\s+/), c.side).at(-1);
      return last ? [{ slug: c.slug, name: c.name, side: c.side, plans: c.plans, pawnStructure: c.pawnStructure, fen: last.after, lastMove: last.uci }] : [];
    });
    return { lessonsDone: rows.map((r) => r.ref!.split("|")[1]!), plans };
  }),
  /** One judged move in a plan quiz or a lesson. */
  middlegameMove: publicProcedure.input(z.object({ ref: z.string().max(80), correct: z.boolean() })).mutation(({ input }) =>
    logActivity({ kind: "middlegame", xp: input.correct ? 3 : 1, correct: input.correct, ref: input.ref })),
  /** Pays once a day per lesson. */
  finishLesson: publicProcedure.input(z.object({ slug: z.string().refine((s) => !!lessonBySlug(s), "There is no lesson by that name.") })).mutation(async ({ ctx, input }) => {
    const ref = `lesson|${input.slug}`;
    const [seen] = await ctx.db.select({ id: activity.id }).from(activity).where(and(eq(activity.ref, ref), eq(activity.day, dayKey()))).limit(1);
    if (!seen) await logActivity({ kind: "middlegame", xp: 10, ref });
  }),

  backup: publicProcedure.mutation(() => exportAll()),
  /** Replaces all progress and settings with the backup, or changes nothing if any part of it is broken. */
  restore: publicProcedure.input(backupSchema).mutation(({ input }) => importAll(input)),
});
