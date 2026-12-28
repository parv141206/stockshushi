import { describe, expect, it } from "vitest";
import { buildTree, toSteps } from "@/lib/chess/course-tree";
import type { Color } from "@/lib/chess/types";
import { openingCheck, type GameMove } from "./opening-check";

const course = (slug: string, side: Color, ...lines: string[]) => {
  const c = { slug, name: slug, side, units: [{ id: "u1", title: "", goal: "", type: "learn" as const, section: "", lines: lines.map((moves, i) => ({ id: `l${i}`, name: "", moves, notes: {} })) }] };
  return { course: c, tree: buildTree(c) };
};
const game = (sans: string): GameMove[] => toSteps(sans.split(" "), "white").map((s, i) => ({ ply: i + 1, san: s.san, uci: s.uci, fenBefore: s.before, fenAfter: s.after, color: i % 2 ? "black" : "white" }));
const caro = course("caro-kann", "black", "e4 c6 d4 d5 e5 Bf5 Nf3 e6", "e4 c6 d4 d5 exd5 cxd5");
const london = course("london", "white", "d4 d5 Bf4 Nf6 e3 e6");

describe("openingCheck", () => {
  it("says when I left, what I played and what the course plays", () => {
    expect(openingCheck(game("e4 c6 d4 d5 e5 e6 Nf3"), [caro], "black")).toMatchObject({ left: "me", ply: 6, played: "e6", expected: ["Bf5"], unit: "u1" });
  });
  it("says when the opponent left, or the course ended", () => {
    expect(openingCheck(game("e4 c6 Nf3 d5"), [caro], "black")).toMatchObject({ left: "opponent", ply: 3 });
    expect(openingCheck(game("e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6"), [caro], "black")).toMatchObject({ left: "end", ply: 6 });
  });
  it("follows other move orders and ignores courses I never entered", () => {
    expect(openingCheck(game("d4 Nf6 Bf4 d5 e3 g6"), [london], "white")).toMatchObject({ left: "opponent", ply: 6, expected: ["e6"] });
    expect(openingCheck(game("d4 d5 e3 Nf6"), [london], "white")).toMatchObject({ left: "me", ply: 3 });
    expect(openingCheck(game("e4 e5 Nf3 Nc6"), [caro], "black")).toBeNull();
  });
});
