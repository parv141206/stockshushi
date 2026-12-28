import { and, gte, lte, sql } from "drizzle-orm";
import { activity, mistakes, openingCards } from "@/server/db/schema";
import { dayKey } from "@/server/activity";
import { getSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

const DAY = 86_400_000;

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
});
