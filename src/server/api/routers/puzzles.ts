import { and, between, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { themeName } from "@/components/puzzles/themes";
import { logActivity } from "@/server/activity";
import { orEmpty } from "@/server/book";
import { db, ref } from "@/server/db";
import { puzzles, puzzleThemes } from "@/server/db/ref-schema";
import { puzzleAttempts } from "@/server/db/schema";
import { getSettings, setSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

const K = 24;
/** A missed puzzle rests this long before it may come back. */
const REST_MS = 10 * 60_000;
const BROAD = new Set(["middlegame", "endgame", "opening"]);

const tagsOf = (p: { themes: string; openingTags: string | null }) => [
  ...p.themes.split(" ").filter(themeName),
  ...(p.openingTags ? [`opening:${p.openingTags.split(" ")[0]}`] : []),
];

async function recentAttempts() {
  return db.select().from(puzzleAttempts).orderBy(desc(puzzleAttempts.at)).limit(3000);
}
type Attempts = Awaited<ReturnType<typeof recentAttempts>>;

/** Puzzles whose latest attempt went wrong, oldest first. */
function missedIds(attempts: Attempts, theme?: string) {
  const latest = new Map<string, Attempts[number]>();
  for (const a of attempts) if (!latest.has(a.puzzleId)) latest.set(a.puzzleId, a);
  return [...latest.values()].filter((a) => !a.correct && (!theme || a.themes.split(" ").includes(theme))).reverse();
}

function themeStats(attempts: Attempts) {
  const stats: Record<string, { n: number; correct: number }> = {};
  for (const a of attempts)
    for (const t of a.themes.split(" ")) {
      const s = (stats[t] ??= { n: 0, correct: 0 });
      s.n++;
      if (a.correct && !a.usedHint) s.correct++;
    }
  return stats;
}

/** Leans towards themes that go wrong most often. Null until there is enough to go on. */
function weakTheme(attempts: Attempts): string | null {
  if (attempts.length < 20) return null;
  const pool = Object.entries(themeStats(attempts.slice(0, 300)))
    .filter(([t, s]) => s.n >= 4 && !BROAD.has(t) && !t.startsWith("opening:"))
    .map(([t, s]) => ({ t, w: ((s.n - s.correct + 1) / (s.n + 2)) ** 2 }));
  let x = Math.random() * pool.reduce((a, p) => a + p.w, 0);
  return pool.find((p) => (x -= p.w) <= 0)?.t ?? null;
}

/** A random unseen puzzle, as close to the rating as the theme allows. */
async function pick(theme: string | null, rating: number, exclude: string[]) {
  for (const width of [75, 200, 500, 3000]) {
    const ids = (
      theme
        ? await orEmpty(ref.select({ id: puzzleThemes.puzzleId }).from(puzzleThemes).where(and(eq(puzzleThemes.theme, theme), between(puzzleThemes.rating, rating - width, rating + width))).orderBy(sql`random()`).limit(40))
        : await orEmpty(ref.select({ id: puzzles.id }).from(puzzles).where(between(puzzles.rating, rating - width, rating + width)).orderBy(sql`random()`).limit(40))
    ).map((r) => r.id).filter((id) => !exclude.includes(id));
    if (!ids.length) continue;
    const seen = new Set((await db.select({ id: puzzleAttempts.puzzleId }).from(puzzleAttempts).where(inArray(puzzleAttempts.puzzleId, ids))).map((r) => r.id));
    const fresh = ids.find((id) => !seen.has(id));
    if (fresh) return fresh;
  }
  return null;
}

export const puzzlesRouter = router({
  /** `theme`: a Lichess theme, "opening:<Family>", "missed", or nothing for the smart mix. */
  next: publicProcedure.input(z.object({ theme: z.string().optional(), exclude: z.array(z.string()).default([]) })).query(async ({ input }) => {
    const { puzzleRating } = await getSettings();
    const attempts = await recentAttempts();
    const onlyMissed = input.theme === "missed";
    const theme = onlyMissed ? undefined : input.theme;
    const missed = missedIds(attempts, theme).filter((a) => !input.exclude.includes(a.puzzleId) && (onlyMissed || a.at < Date.now() - REST_MS));
    let id: string | null = null;
    if (missed[0] && (onlyMissed || Math.random() < 0.2)) id = missed[0].puzzleId;
    const again = id !== null;
    if (!id && !onlyMissed) {
      const weak = !theme && Math.random() < 0.5 ? weakTheme(attempts) : null;
      id = await pick(theme ?? weak, puzzleRating, input.exclude);
    }
    if (!id) return null;
    const [p] = await orEmpty(ref.select().from(puzzles).where(eq(puzzles.id, id)));
    return p ? { id: p.id, fen: p.fen, moves: p.moves.split(" "), rating: p.rating, themes: tagsOf(p), again } : null;
  }),

  /** One result per puzzle shown: the first wrong move or a peek at the solution counts as a miss. */
  attempt: publicProcedure
    .input(z.object({ id: z.string(), correct: z.boolean(), usedHint: z.boolean(), ms: z.number().int().min(0) }))
    .mutation(async ({ input }) => {
      const [p] = await ref.select().from(puzzles).where(eq(puzzles.id, input.id));
      if (!p) throw new Error("Unknown puzzle");
      const { puzzleRating: before } = await getSettings();
      const seenBefore = (await db.select({ id: puzzleAttempts.id }).from(puzzleAttempts).where(eq(puzzleAttempts.puzzleId, p.id)).limit(1)).length > 0;
      const expected = 1 / (1 + 10 ** ((p.rating - before) / 400));
      const k = seenBefore || (input.correct && input.usedHint) ? K / 3 : K;
      const rating = Math.max(400, Math.min(3200, Math.round(before + k * (Number(input.correct) - expected))));
      await db.insert(puzzleAttempts).values({
        puzzleId: p.id, puzzleRating: p.rating, themes: tagsOf(p).join(" "), correct: input.correct, usedHint: input.usedHint, ms: input.ms, ratingAfter: rating, at: Date.now(),
      });
      await setSettings({ puzzleRating: rating });
      await logActivity({ kind: "puzzle", xp: input.correct ? 5 : 1, correct: input.correct, ref: p.id });
      return { rating, delta: rating - before };
    }),

  stats: publicProcedure.query(async () => {
    const attempts = await recentAttempts();
    const [any] = await orEmpty(ref.select({ id: puzzles.id }).from(puzzles).limit(1));
    return { ready: !!any, rating: (await getSettings()).puzzleRating, themes: themeStats(attempts), missed: missedIds(attempts).length };
  }),
});
