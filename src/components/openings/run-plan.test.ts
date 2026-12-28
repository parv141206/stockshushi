import { expect, it } from "vitest";
import { buildTree } from "@/lib/chess/course-tree";
import { reviewPlan, unitPlan, type Run, type RunPlan } from "./run-plan";

const l = (id: string, moves: string) => ({ id, name: id, moves, notes: {} });
const { lines } = buildTree({ slug: "t", name: "T", side: "white", units: [{ id: "u", title: "", goal: "", section: "", type: "learn", lines: [
  l("a", "d4 d5 Bf4 Nf6 e3"), l("b", "d4 d5 Bf4 c5 e3 Nc6 c3"), l("c", "d4 Nf6 Bf4 g6 Nc3"),
] }] });
const show = (r: Run | null) => r && `${r.kind} ${r.line.name} ${r.ask}`;
const drain = (p: RunPlan, onRun?: (r: Run) => void) => {
  const out: string[] = [];
  for (let r = p.next(); r && out.length < 50; r = p.next()) {
    if (r.kind === "learn") r.ask.forEach((i) => p.learned(r!.line.steps[i]!.epd));
    onRun?.(r);
    out.push(show(r)!);
  }
  return out;
};

it("teaches only what is new, tests each line, then mixes", () => {
  const out = drain(unitPlan({ lines, extra: [], replies: {}, strength: {} }, () => 0.5));
  expect(out.slice(0, 6)).toEqual(["learn a 0,2,4", "drill a 0,2,4", "learn b 4,6", "drill b 0,2,4,6", "learn c 2,4", "drill c 0,2,4"]);
  expect(out).toHaveLength(8);
  expect(out.slice(6).every((x) => x.startsWith("drill"))).toBe(true);
});
it("covers all lines without teaching once they are known, and skips the solid start", () => {
  const strength = Object.fromEntries(lines.flatMap((x) => x.steps).filter((s) => s.mine).map((s) => [s.epd, 0.2]));
  strength[lines[0]!.steps[0]!.epd] = 1;
  const out = drain(unitPlan({ lines, extra: [], replies: {}, strength }));
  expect(new Set(out.slice(0, 3))).toEqual(new Set(["drill a 2,4", "drill b 2,4,6", "drill c 2,4"]));
});
it("brings a miss back after one other run, once", () => {
  const p = reviewPlan(lines.map((line) => ({ line, ask: [2] })));
  const first = p.next()!;
  p.miss(first, 2); p.miss(first, 2);
  expect([p.next(), p.next(), p.next(), p.next()].map(show)).toEqual(["review b 2", "recall a 2", "review c 2", null]);
});
it("a miss on the last run still comes back", () => {
  const p = reviewPlan([{ line: lines[0]!, ask: [2] }]);
  p.miss(p.next()!, 2);
  expect([p.next(), p.next()].map(show)).toEqual(["recall a 2", null]);
});
it("can skip teaching", () => {
  const p = unitPlan({ lines: lines.slice(0, 1), extra: [], replies: {}, strength: {} });
  expect(show(p.skipLearn(p.next()!))).toBe("drill a 0,2,4");
  expect(drain(p)).toEqual(["drill a 0,2,4"]);
});
