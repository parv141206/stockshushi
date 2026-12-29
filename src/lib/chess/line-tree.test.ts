import { DEFAULT_POSITION } from "chess.js";
import { expect, test } from "vitest";
import { addLine, layout, lineMoves, lossOf, newTree, removeBranch, ROOT, rootEarlier, setResult } from "./line-tree";

const u = (s: string) => s.split(" ").map((uci) => ({ uci }));
const base = () => addLine(newTree(DEFAULT_POSITION), ROOT, u("e2e4 e7e5 g1f3"), "game").tree;

test("a line that starts the same shares its positions", () => {
  const { tree, end } = addLine(base(), ROOT, u("e2e4 c7c5"), "engine");
  expect(end).toBe("e2e4 c7c5");
  expect(tree["e2e4"]!.kids).toEqual(["e2e4 e7e5", "e2e4 c7c5"]);
  expect(tree["e2e4"]!.origin).toBe("game");
});

test("stops at an illegal move", () => {
  expect(addLine(newTree(DEFAULT_POSITION), ROOT, u("e2e4 e2e4 e7e5"), "mine").end).toBe("e2e4");
});

test("removing a branch takes everything after it, and never the root", () => {
  expect(Object.keys(removeBranch(base(), "e2e4 e7e5"))).toEqual([ROOT, "e2e4"]);
  expect(removeBranch(base(), "e2e4 e7e5")["e2e4"]!.kids).toEqual([]);
  expect(Object.keys(removeBranch(base(), ROOT))).toHaveLength(4);
});

test("a shallow score never replaces a deep one, and losses are seen from the mover", () => {
  const line = (uci: string, cp: number, depth: number) => ({ multipv: 1, depth, cp, mate: null, pv: [uci] });
  let t = setResult(base(), ROOT, { fen: DEFAULT_POSITION, depth: 18, lines: [line("e2e4", 30, 18)] });
  t = setResult(t, ROOT, { fen: DEFAULT_POSITION, depth: 8, lines: [line("e2e4", -300, 8)] });
  expect(t[ROOT]!.score!.cp).toBe(30);
  expect(t["e2e4"]!.score!.cp).toBe(30);
  expect(lossOf(t, "e2e4")).toBe(0);
  t = setResult(t, "e2e4 e7e5", { fen: t["e2e4 e7e5"]!.fen, depth: 18, lines: [line("g1f3", 400, 18)] });
  expect(lossOf(t, "e2e4 e7e5")).toBeGreaterThan(20);
});

test("a mate count is only given to the first move of a line", () => {
  expect(lineMoves({ multipv: 1, depth: 10, cp: null, mate: 2, pv: ["e2e4", "e7e5"] }, 2).map((m) => m.score?.mate)).toEqual([2, undefined]);
});

test("starting one move earlier keeps every branch", () => {
  const whole = addLine(base(), "e2e4", u("c7c5"), "engine").tree;
  const later = addLine(addLine(newTree(whole["e2e4"]!.fen), ROOT, u("e7e5 g1f3"), "game").tree, ROOT, u("c7c5"), "engine").tree;
  expect(rootEarlier(later, DEFAULT_POSITION, "e2e4")).toEqual(whole);
});

test("branches never share a row", () => {
  const { tree } = addLine(base(), "e2e4", u("c7c5 g1f3"), "engine");
  const l = layout(tree);
  expect([l.cols, l.rows]).toEqual([4, 2]);
  expect(l.at["e2e4 e7e5 g1f3"]).toEqual({ col: 3, row: 0 });
  expect(l.at["e2e4 c7c5"]).toEqual({ col: 2, row: 1 });
  expect(new Set(Object.values(l.at).map((p) => `${p.col},${p.row}`)).size).toBe(Object.keys(tree).length);
});
