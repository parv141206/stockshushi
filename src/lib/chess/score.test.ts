import { expect, it } from "vitest";
import { formatScore } from "./score";
it("formats scores without a negative zero", () => {
  const f = (cp: number) => formatScore({ cp, mate: null });
  expect([f(-4), f(4), f(130), f(-40)]).toEqual(["0.0", "0.0", "+1.3", "-0.4"]);
  expect(formatScore({ cp: null, mate: -2 })).toBe("-M2");
});
