import { describe, expect, it } from "vitest";
import { arrowPoints, toggle } from "./drawing";

describe("drawing", () => {
  it("the same shape twice is gone, another colour repaints it", () => {
    const a = { from: "e2", to: "e4", ink: "orange" as const };
    expect(toggle([a], { ...a })).toEqual([]);
    expect(toggle([a], { ...a, ink: "green" })).toEqual([{ ...a, ink: "green" }]);
    expect(toggle([a], { from: "e2", ink: "red" })).toHaveLength(2);
  });
  it("points at the target from both sides, with a corner for knights", () => {
    expect(arrowPoints("e2", "e4", "white").split(" ")).toHaveLength(7);
    expect(arrowPoints("e2", "e4", "white").split(" ")).toContain("450,450");
    expect(arrowPoints("e2", "e4", "black").split(" ")).toContain("350,350");
    const n = arrowPoints("g1", "f3", "white").split(" ");
    expect(n).toHaveLength(9);
    expect(n).toContain("550,550");
  });
});
