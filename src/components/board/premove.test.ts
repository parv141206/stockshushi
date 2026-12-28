import { expect, it } from "vitest";
import { legalPremove, premoveDests, withPremoves } from "./premove";
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
it("offers moves that are not legal yet, but never onto a king", () => {
  const d = premoveDests(`${START} b KQkq - 0 1`, "white");
  expect(d.get("f1")).toContain("c4"); // e2 may be gone by then
  expect(d.get("d1")).not.toContain("d9");
  expect(d.get("e2")!.sort()).toEqual(["d3", "e3", "e4", "f3"]);
  expect(d.get("e1")).toEqual(expect.arrayContaining(["g1", "c1"]));
  expect(premoveDests("4k3/8/8/8/8/8/8/K3R3 b - - 0 1", "white").get("e1")).not.toContain("e8");
  expect(d.has("e7")).toBe(false);
});
it("shows the board after the queue: castling moves the rook, pawns become queens", () => {
  expect(withPremoves("4k3/P7/8/8/8/8/8/4K2R b K - 0 1", ["e1g1", "a7a8"])).toBe("Q3k3/8/8/8/8/8/8/5RK1 b - - 0 1");
  expect(withPremoves(`${START} b KQkq - 0 1`, ["e2e4", "f1c4"]).split(" ")[0]).toBe("rnbqkbnr/pppppppp/8/8/2B1P3/8/PPPP1PPP/RNBQK1NR");
});
it("plays only what turned out legal", () => {
  expect(legalPremove(`${START} w KQkq - 0 1`, "f1c4")).toBeNull();
  expect(legalPremove(`${START} w KQkq - 0 1`, "g1f3")).toBe("g1f3");
  expect(legalPremove("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7a8")).toBe("a7a8q");
});
