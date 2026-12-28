import { expect, it } from "vitest";
import { gradeSrs, newSrs } from "./srs";
it("pushes known cards out and brings missed ones back", () => {
  const t = Date.now();
  let good = newSrs(t), at = t;
  for (let i = 0; i < 4; i++) { good = gradeSrs(good, "good", at); at = good.due; }
  expect(good.due - good.lastReview!).toBeGreaterThan(5 * 86_400_000);
  const bad = gradeSrs(JSON.parse(JSON.stringify(good)), "again", at);
  expect(bad.due - at).toBeLessThan(86_400_000);
  expect(bad.lapses).toBe(1);
});
