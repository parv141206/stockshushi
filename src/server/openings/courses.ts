import { asc } from "drizzle-orm";
import { COURSES } from "@/content/openings";
import { allUnits, buildTree, type CourseTree, type CustomLine } from "@/lib/chess/course-tree";
import type { Course, CourseUnit } from "@/lib/chess/types";
import type { SrsColumns } from "@/lib/srs";
import { db } from "@/server/db";
import { customLines, openingCards, unitProgress } from "@/server/db/schema";

const cache = new WeakMap<Course, { key: string; tree: CourseTree }>();

/** Building a tree replays every line, so keep it until the course file or the user's lines change. */
function treeOf(course: Course, custom: CustomLine[]) {
  const key = custom.map((l) => l.id).join();
  let hit = cache.get(course);
  if (hit?.key !== key) cache.set(course, (hit = { key, tree: buildTree(course, custom) }));
  return hit.tree;
}

export type CardRow = typeof openingCards.$inferSelect;
export interface LoadedCourse {
  course: Course;
  units: CourseUnit[];
  tree: CourseTree;
  custom: CustomLine[];
  cards: Map<string, CardRow>;
  progress: Map<string, typeof unitProgress.$inferSelect>;
}

export async function loadCourses(slugs?: string[]): Promise<LoadedCourse[]> {
  const [custom, cards, progress] = await Promise.all([
    db.select().from(customLines).orderBy(asc(customLines.id)), db.select().from(openingCards), db.select().from(unitProgress),
  ]);
  return COURSES.filter((c) => !slugs || slugs.includes(c.slug)).map((course) => {
    const mine = custom.filter((l) => l.course === course.slug);
    return {
      course, custom: mine, units: allUnits(course, mine), tree: treeOf(course, mine),
      cards: new Map(cards.filter((c) => c.course === course.slug).map((c) => [c.epd, c])),
      progress: new Map(progress.filter((p) => p.course === course.slug).map((p) => [p.unit, p])),
    };
  });
}

/** 0..1. A card counts as fully known once FSRS expects it to last three weeks. */
export const strengthOf = (c: Pick<SrsColumns, "state" | "stability">) => (c.state === 0 ? 0 : c.state === 2 ? Math.max(0.3, Math.min(1, c.stability / 21)) : 0.15);

/** First unit not finished yet. */
export const nextUnitOf = (l: LoadedCourse) => l.units.find((u) => !l.progress.get(u.id)?.runs) ?? null;
