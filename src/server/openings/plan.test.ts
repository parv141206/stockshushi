import { expect, it } from "vitest";
import { buildTree } from "@/lib/chess/course-tree";
import { interleave, orphanRep, planReps } from "./plan";

const l = (id: string, moves: string) => ({ id, name: id, moves, notes: {} });
const { lines } = buildTree({ slug: "t", name: "T", side: "white", units: [{ id: "u", title: "", goal: "", section: "", type: "learn", lines: [l("a", "d4 d5 Bf4 Nf6 e3"), l("b", "d4 d5 Bf4 c5 e3 Nc6 c3")] }] });
const key = (line: number, step: number) => lines[line]!.steps[step]!.epd;

it("asks due positions of one line in one run, each card once", () => {
  const { reps } = planReps([key(0, 2), key(1, 4), key(1, 6), key(0, 4)], lines);
  expect(reps.map((r) => [r.line.name, r.ask])).toEqual([["b", [2, 4, 6]], ["a", [4]]]);
});
it("keeps cards whose position left the course", () => {
  expect(planReps(["gone"], lines)).toEqual({ reps: [], orphans: ["gone"] });
  const r = orphanRep({ course: "t", unit: "u", path: ["e2e4"], moves: ["c7c6", "e7e5"] }, "T");
  expect(r.line.side).toBe("black");
  expect(r.line.steps[1]).toMatchObject({ mine: true, san: "c6", accept: ["c7c6", "e7e5"] });
});
it("interleaves", () => expect(interleave([[1, 2, 3], [4], [5, 6]])).toEqual([1, 4, 5, 2, 6, 3]));
