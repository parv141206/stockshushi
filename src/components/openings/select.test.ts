import { expect, it } from "vitest";
import { buildTree } from "@/lib/chess/course-tree";
import { pickLine, surprises, type Replies } from "./select";

const l = (id: string, moves: string) => ({ id, name: id, moves, notes: {} });
const tree = buildTree({ slug: "t", name: "T", side: "white", units: [{ id: "u", title: "", goal: "", section: "", type: "learn", lines: [
  l("c5", "d4 d5 Bf4 c5 e3"), l("nf6", "d4 d5 Bf4 Nf6 e3"), l("bf5", "d4 d5 Bf4 Bf5 c4"),
] }] });
const fork = tree.lines[0]!.steps[3]!.epd;
const replies: Replies = { [fork]: [
  { uci: "g8f6", san: "Nf6", share: 0.5 }, { uci: "e7e6", san: "e6", share: 0.2 }, { uci: "c7c5", san: "c5", share: 0.1 }, { uci: "c8f5", san: "Bf5", share: 0.1 }, { uci: "a7a6", san: "a6", share: 0.01 },
] };
/** Small seeded generator so the counts below never flake. */
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const count = (strength: Record<string, number>) => {
  const rng = seeded(), n: Record<string, number> = {};
  for (let i = 0; i < 3000; i++) { const k = pickLine(tree.lines, replies, strength, rng)!.name; n[k] = (n[k] ?? 0) + 1; }
  return n;
};

it("plays common replies more often", () => {
  const n = count({});
  expect(n.nf6!).toBeGreaterThan(n.c5! * 2.5);
  expect(n.bf5!).toBeGreaterThan(300);
});
it("brings weak branches back more", () => {
  const known = Object.fromEntries(tree.lines.flatMap((x) => x.steps).filter((s) => s.mine).map((s) => [s.epd, 1]));
  const weakSpot = tree.lines[2]!.steps[4]!.epd;
  const a = count(known), b = count({ ...known, [weakSpot]: 0 });
  expect(b.bf5! / a.bf5!).toBeGreaterThan(1.8);
});
it("covers every line once covered ones are removed", () => {
  const rng = seeded(3), seen = new Set<string>();
  let left = tree.lines;
  while (left.length) { const p = pickLine(left, replies, {}, rng)!; seen.add(p.name); left = left.filter((x) => x !== p); }
  expect(seen.size).toBe(3);
});
it("offers only real, common, uncovered replies as surprises", () => {
  const inCourse = (e: string, uci: string) => !!tree.nodes.get(e)?.moves.some((m) => m.uci === uci);
  expect(surprises(tree.lines[0]!, 4, replies, inCourse).map((s) => [s.san, s.at])).toEqual([["e6", 3]]);
  expect(surprises(tree.lines[0]!, 2, replies, inCourse)).toEqual([]);
});
