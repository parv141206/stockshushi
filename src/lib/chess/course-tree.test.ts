import { describe, expect, it } from "vitest";
import { epd } from "./score";
import { buildTree, MY_LINES, myNodes, toSteps } from "./course-tree";
import type { Course } from "./types";

const line = (id: string, moves: string, notes = {}) => ({ id, name: id, moves, notes });
const course: Pick<Course, "slug" | "name" | "side" | "units"> = {
  slug: "t", name: "T", side: "white",
  units: [
    { id: "u1", title: "", goal: "", type: "learn", section: "", lines: [line("a", "d4 d5 Bf4 Nf6 e3", { 3: "Bishop first" })] },
    { id: "u2", title: "", goal: "", type: "branch", section: "", lines: [line("b", "d4 Nf6 Bf4 d5 e3 c5 c3"), line("c", "d4 d5 Nf3 Nf6 Bf4")] },
  ],
};
const at = (moves: string) => epd(toSteps(moves.split(" "), "white").at(-1)!.after);

describe("course tree", () => {
  const t = buildTree(course);
  it("merges transpositions and remembers who introduced a position", () => {
    expect(at("d4 d5 Bf4 Nf6")).toBe(at("d4 Nf6 Bf4 d5"));
    const n = t.nodes.get(at("d4 d5 Bf4 Nf6"))!;
    expect(n).toMatchObject({ mine: true, unit: "u1", line: "u1/a", path: ["d2d4", "d7d5", "c1f4", "g8f6"] });
    expect(n.moves).toHaveLength(1);
    expect(n.moves[0]!.lines).toEqual(["u1/a", "u2/b"]);
  });
  it("knows whose move it is", () => {
    expect(myNodes(t).every((n) => n.epd.split(" ")[1] === "w")).toBe(true);
    const black = buildTree({ ...course, side: "black" });
    expect(myNodes(black).every((n) => n.epd.split(" ")[1] === "b")).toBe(true);
  });
  it("accepts every course move, main move first, in all lines", () => {
    expect(t.nodes.get(at("d4 d5"))!.moves.map((m) => m.san)).toEqual(["Bf4", "Nf3"]);
    expect(t.lines[2]!.steps[2]!.accept).toEqual(["c1f4", "g1f3"]);
    expect(t.lines[0]!.steps[2]!.note).toBe("Bishop first");
  });
  it("adds custom lines and castling in standard UCI", () => {
    const c = buildTree(course, [{ id: 7, name: "Mine", moves: ["d2d4", "d7d5", "c1f4", "c7c5", "e2e3"] }]);
    expect(c.nodes.get(at("d4 d5 Bf4 c5"))).toMatchObject({ unit: MY_LINES, line: "my-lines/7" });
    expect(c.nodes.get(at("d4 d5 Bf4"))!.moves.map((m) => m.san)).toEqual(["Nf6", "c5"]);
    expect(toSteps("e4 e5 Nf3 Nc6 Bb5 a6 O-O".split(" "), "white").at(-1)!.uci).toBe("e1g1");
  });
  it("names the broken line when a move is illegal", () => {
    expect(() => buildTree(course, [{ id: 9, name: "x", moves: ["d2d5"] }])).toThrow("t my-lines/9");
  });
});
