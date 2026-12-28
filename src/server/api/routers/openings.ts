import { TRPCError } from "@trpc/server";
import { and, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { courseBySlug } from "@/content/openings";
import { MY_LINES, myNodes, toSteps, type PlayLine } from "@/lib/chess/course-tree";
import { epd } from "@/lib/chess/score";
import { gradeSrs, newSrs, type Outcome } from "@/lib/srs";
import { logActivity } from "@/server/activity";
import { bookMoves } from "@/server/book";
import { activity, customLines, openingCards, unitProgress } from "@/server/db/schema";
import { loadCourses, nextUnitOf, strengthOf, type LoadedCourse } from "@/server/openings/courses";
import { interleave, orphanRep, planReps, type Rep } from "@/server/openings/plan";
import { getSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

const REVIEW_CARDS = 40;
const EXTRA_CARDS = 12;

async function load(slug: string): Promise<LoadedCourse> {
  const [l] = await loadCourses([slug]);
  if (!l) throw new TRPCError({ code: "NOT_FOUND", message: "There is no course by that name." });
  return l;
}

function summary(l: LoadedCourse, now: number) {
  const mine = myNodes(l.tree);
  const cards = [...l.cards.values()];
  const next = nextUnitOf(l);
  return {
    units: l.units.length,
    unitsDone: l.units.filter((u) => l.progress.get(u.id)?.runs).length,
    due: cards.filter((c) => c.due <= now).length,
    positions: mine.length,
    learned: mine.filter((n) => l.cards.has(n.epd)).length,
    mastery: mine.reduce((a, n) => a + (l.cards.has(n.epd) ? strengthOf(l.cards.get(n.epd)!) : 0), 0) / Math.max(1, mine.length),
    next: next && { id: next.id, title: next.title, goal: next.goal },
  };
}

/** What people at the user's level play at every opponent turn of these lines. */
async function repliesFor(lines: PlayLine[]) {
  const fens = new Map(lines.flatMap((l) => l.steps.filter((s) => !s.mine).map((s) => [s.epd, s.before] as const)));
  const entries = await Promise.all([...fens].map(async ([key, fen]) => [key, (await bookMoves(fen)).moves.map(({ uci, san, share }) => ({ uci, san, share }))] as const));
  return Object.fromEntries(entries);
}
const strengths = (cards: Iterable<{ epd: string; state: number; stability: number }>) => Object.fromEntries([...cards].map((c) => [c.epd, strengthOf(c)]));
/** Every position the course knows, line ends included, to spot transpositions. */
const positions = (l: LoadedCourse) => [...new Set([...l.tree.nodes.keys(), ...l.tree.lines.flatMap((x) => (x.steps.length ? [epd(x.steps.at(-1)!.after)] : []))])];

const uci = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
const unitKey = z.object({ course: z.string(), unit: z.string() });

export const openingsRouter = router({
  list: publicProcedure.query(async () => {
    const now = Date.now();
    const { activeCourses } = await getSettings();
    return (await loadCourses()).map((l) => {
      const { slug, name, side, tagline, level, theoryLoad, sharpness } = l.course;
      const mirror = l.course.mirror ? courseBySlug(l.course.mirror) : undefined;
      const tabiya = l.tree.lines.find((x) => x.key.endsWith(`/${l.course.tabiya}`)) ?? l.tree.lines[0];
      return {
        slug, name, side, tagline, level, theoryLoad, sharpness, ...summary(l, now),
        active: activeCourses.includes(slug),
        mirror: mirror ? { slug: mirror.slug, name: mirror.name } : null,
        fen: tabiya?.steps.at(-1)?.after ?? toSteps(["e2e4"], "white")[0]!.before,
      };
    });
  }),

  course: publicProcedure.input(z.object({ slug: z.string() })).query(async ({ input }) => {
    const l = await load(input.slug);
    const { units: _units, mirror, ...info } = l.course;
    const other = mirror ? courseBySlug(mirror) : undefined;
    const s = summary(l, Date.now());
    return {
      ...info, ...s,
      mirror: other ? { slug: other.slug, name: other.name, tagline: other.tagline } : null,
      active: (await getSettings()).activeCourses.includes(l.course.slug),
      path: l.units.map((u) => {
        const p = l.progress.get(u.id);
        return {
          id: u.id, title: u.title, goal: u.goal, type: u.type, section: u.section, lines: u.lines.length,
          stars: p?.stars ?? 0, runs: p?.runs ?? 0, status: p?.runs ? ("done" as const) : u.id === s.next?.id ? ("current" as const) : ("locked" as const),
        };
      }),
      custom: l.custom.map((c) => ({ id: c.id, name: c.name, san: toSteps(c.moves, l.course.side).map((x) => x.san) })),
    };
  }),

  /** The next unit on the active path. Takes turns between courses so both colours move forward. */
  continueUnit: publicProcedure.query(async () => {
    const { activeCourses } = await getSettings();
    const open = (await loadCourses(activeCourses))
      .map((l) => ({ l, unit: nextUnitOf(l), done: [...l.progress.values()].filter((p) => p.runs).length, order: activeCourses.indexOf(l.course.slug) }))
      .filter((x) => x.unit)
      .sort((a, b) => a.done - b.done || a.order - b.order);
    const first = open[0];
    return first ? { course: first.l.course.slug, courseName: first.l.course.name, unit: first.unit!.id, unitTitle: first.unit!.title, unitGoal: first.unit!.goal } : null;
  }),

  startUnit: publicProcedure.input(unitKey).query(async ({ input }) => {
    const l = await load(input.course);
    const i = l.units.findIndex((u) => u.id === input.unit);
    const unit = l.units[i];
    if (!unit) throw new TRPCError({ code: "NOT_FOUND", message: "There is no unit by that name in this course." });
    const lines = l.tree.lines.filter((x) => x.unit === unit.id);
    // A boss also throws in lines from its section that the user has already met.
    const section = new Set(l.units.filter((u) => u.section === unit.section && u.id !== unit.id).map((u) => u.id));
    const extra = unit.type !== "boss" ? [] : l.tree.lines.filter((x) => section.has(x.unit) && x.steps.every((s) => !s.mine || l.cards.has(s.epd)));
    const p = l.progress.get(unit.id);
    const next = l.units[i + 1];
    return {
      course: { slug: l.course.slug, name: l.course.name, side: l.course.side },
      unit: { id: unit.id, title: unit.title, goal: unit.goal, type: unit.type, section: unit.section },
      lines, extra,
      replies: await repliesFor([...lines, ...extra]),
      strength: strengths(l.cards.values()),
      positions: positions(l),
      best: { stars: p?.stars ?? 0, accuracy: p?.bestAccuracy ?? 0 },
      next: next ? { id: next.id, title: next.title } : null,
    };
  }),

  /** `learned` only creates the card. Otherwise the first answer per session grades it; later ones change nothing. */
  answer: publicProcedure
    .input(z.object({ session: z.string().min(8).max(64), course: z.string(), epd: z.string(), uci, learned: z.boolean().default(false), hint: z.boolean().default(false), ms: z.number().min(0) }))
    .mutation(async ({ ctx, input }) => {
      const where = and(eq(openingCards.course, input.course), eq(openingCards.epd, input.epd));
      let [card] = await ctx.db.select().from(openingCards).where(where);
      const [l] = await loadCourses([input.course]);
      const node = l?.tree.nodes.get(input.epd);
      const moves = node?.mine ? node.moves.map((m) => m.uci) : card?.moves;
      if (!moves) throw new TRPCError({ code: "NOT_FOUND", message: "That position is not in this course." });
      if (!card) {
        await ctx.db.insert(openingCards).values({ course: input.course, unit: node!.unit, epd: input.epd, moves, path: node!.path, ...newSrs() }).onConflictDoNothing();
        [card] = await ctx.db.select().from(openingCards).where(where);
      }
      const correct = moves.includes(input.uci);
      const ref = `${input.session}|${input.course}|${input.epd}`;
      const done = { correct, counted: false, due: card!.due };
      if (input.learned) return done;
      const [before] = await ctx.db.select({ id: activity.id }).from(activity).where(and(eq(activity.kind, "opening"), eq(activity.ref, ref))).limit(1);
      if (before) return done;
      const outcome: Outcome = !correct ? "again" : input.hint ? "hard" : card!.state === 2 && input.ms < 2500 ? "easy" : "good";
      const next = gradeSrs(card!, outcome);
      await ctx.db.update(openingCards).set({ ...next, moves }).where(eq(openingCards.id, card!.id));
      await logActivity({ kind: "opening", xp: correct ? 2 : 0, correct, ref });
      return { correct, counted: true, due: next.due };
    }),

  finishUnit: publicProcedure.input(unitKey.extend({ correct: z.number().min(0), total: z.number().int().min(1) })).mutation(async ({ ctx, input }) => {
    const l = await load(input.course);
    if (!l.units.some((u) => u.id === input.unit)) throw new TRPCError({ code: "NOT_FOUND", message: "There is no unit by that name in this course." });
    const accuracy = Math.min(1, input.correct / input.total);
    const stars = accuracy >= 0.95 ? 3 : accuracy >= 0.8 ? 2 : 1;
    const old = l.progress.get(input.unit);
    const now = Date.now();
    await ctx.db.insert(unitProgress).values({ course: input.course, unit: input.unit, stars, runs: 1, bestAccuracy: accuracy, completedAt: now }).onConflictDoUpdate({
      target: [unitProgress.course, unitProgress.unit],
      set: { stars: sql`max(${unitProgress.stars}, ${stars})`, runs: sql`${unitProgress.runs} + 1`, bestAccuracy: sql`max(${unitProgress.bestAccuracy}, ${accuracy})`, completedAt: now },
    });
    await logActivity({ kind: "opening", xp: 15, ref: `unit|${input.course}|${input.unit}` });
    return { stars, accuracy, xp: 15, newBest: !old || accuracy > old.bestAccuracy };
  }),

  /** Due cards of all courses, mixed. `extra` serves the weakest cards when nothing is due. */
  due: publicProcedure.input(z.object({ extra: z.boolean().default(false) })).query(async ({ ctx, input }) => {
    const now = Date.now();
    const total = (await ctx.db.select({ n: sql<number>`count(*)` }).from(openingCards).where(lte(openingCards.due, now)))[0]?.n ?? 0;
    const known = (await ctx.db.select({ n: sql<number>`count(*)` }).from(openingCards))[0]?.n ?? 0;
    const rows = input.extra
      ? await ctx.db.select().from(openingCards).orderBy(openingCards.stability, sql`${openingCards.lapses} desc`).limit(EXTRA_CARDS)
      : await ctx.db.select().from(openingCards).where(lte(openingCards.due, now)).orderBy(openingCards.due).limit(REVIEW_CARDS);
    const loaded = await loadCourses([...new Set(rows.map((r) => r.course))]);
    const groups: Rep[][] = [...new Set(rows.map((r) => r.course))].map((slug) => {
      const cards = rows.filter((r) => r.course === slug);
      const { reps, orphans } = planReps(cards.map((c) => c.epd), loaded.find((l) => l.course.slug === slug)?.tree.lines ?? []);
      return [...reps, ...orphans.map((e) => orphanRep(cards.find((c) => c.epd === e)!, courseBySlug(slug)?.name ?? slug))];
    });
    const reps = interleave(groups);
    return {
      total, known, cards: rows.length, reps,
      replies: await repliesFor(reps.map((r) => r.line)),
      strength: strengths(rows),
      positions: Object.fromEntries(loaded.map((l) => [l.course.slug, positions(l)])),
    };
  }),

  /** Keep a branch met in surprise mode: UCI moves from the start, ending with the user's reply. */
  addLine: publicProcedure
    .input(z.object({ course: z.string(), name: z.string().trim().min(1).max(80), moves: z.array(uci).min(2).max(60), source: z.string().max(40).default("surprise") }))
    .mutation(async ({ ctx, input }) => {
      const l = await load(input.course);
      let steps;
      try { steps = toSteps(input.moves, l.course.side); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "That line has a move that is not legal." }); }
      const last = steps.at(-1)!;
      if (!last.mine) throw new TRPCError({ code: "BAD_REQUEST", message: "The line has to end with your own move." });
      const same = l.custom.find((c) => c.moves.join() === input.moves.join());
      const id = same?.id ?? (await ctx.db.insert(customLines).values({ course: input.course, name: input.name, moves: steps.map((s) => s.uci), source: input.source, createdAt: Date.now() }).returning({ id: customLines.id }))[0]!.id;
      const { tree } = await load(input.course);
      // Every position of mine on it becomes a card, due now if it is new.
      for (const s of steps.filter((x) => x.mine)) {
        const node = tree.nodes.get(s.epd)!;
        const moves = node.moves.map((m) => m.uci);
        await ctx.db.insert(openingCards).values({ course: input.course, unit: node.unit, epd: s.epd, moves, path: node.path, ...newSrs() })
          .onConflictDoUpdate({ target: [openingCards.course, openingCards.epd], set: { moves } });
      }
      return { id, added: !same };
    }),

  removeLine: publicProcedure.input(z.object({ id: z.number().int() })).mutation(async ({ ctx, input }) => {
    const [row] = await ctx.db.delete(customLines).where(eq(customLines.id, input.id)).returning();
    if (!row) return { removed: false };
    const [l] = await loadCourses([row.course]);
    // Drop only the cards that this line alone brought in.
    if (l) for (const s of toSteps(row.moves, l.course.side)) {
      if (s.mine && !l.tree.nodes.has(s.epd)) await ctx.db.delete(openingCards).where(and(eq(openingCards.course, row.course), eq(openingCards.epd, s.epd)));
    }
    if (l && !l.custom.length) await ctx.db.delete(unitProgress).where(and(eq(unitProgress.course, row.course), eq(unitProgress.unit, MY_LINES)));
    return { removed: true };
  }),
});
