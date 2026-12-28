import type { CourseTree } from "@/lib/chess/course-tree";
import { epd } from "@/lib/chess/score";
import type { Color, Course } from "@/lib/chess/types";

export interface GameMove { ply: number; san: string; uci: string; fenBefore: string; fenAfter: string; color: Color }
export interface OpeningCheck {
  course: Pick<Course, "slug" | "name">;
  /** me/opponent = who left the course with move `ply`; end = `ply` was the last move the course covers. */
  left: "me" | "opponent" | "end";
  ply: number;
  unit: string;
  played: string;
  /** SAN moves the course knows here, main move first. */
  expected: string[];
}

/** Finds the last course position the game reached (whatever the move order) and what happened there, for the course that fits best. */
export function openingCheck(moves: GameMove[], courses: { course: Pick<Course, "slug" | "name">; tree: CourseTree }[], me: Color): OpeningCheck | null {
  let best: OpeningCheck | null = null;
  for (const { course, tree } of courses) {
    const i = moves.map((m) => tree.nodes.has(epd(m.fenBefore))).lastIndexOf(true);
    if (i < 0 || !moves.slice(0, i).some((m) => m.color === me) || (best && best.ply > i + 1)) continue;
    const m = moves[i]!, node = tree.nodes.get(epd(m.fenBefore))!;
    const inCourse = node.moves.some((x) => x.uci === m.uci);
    best = {
      course: { slug: course.slug, name: course.name }, unit: node.unit, ply: m.ply, played: m.san, expected: node.moves.map((x) => x.san),
      left: inCourse ? "end" : m.color === me ? "me" : "opponent",
    };
  }
  return best;
}
