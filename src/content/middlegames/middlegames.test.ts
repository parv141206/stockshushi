import { Chess, type Square } from "chess.js";
import { expect, it } from "vitest";
import { LESSONS } from "./index";

it.each(LESSONS.flatMap((l) => l.examples.map((e, i) => [`${l.slug} ${i + 1}`, e] as const)))("%s: moves are legal and arrows start on a piece", (_, e) => {
  for (const san of e.best) expect(() => new Chess(e.fen).move(san)).not.toThrow();
  // Some arrows show the follow-up, so a start square may be filled by another arrow's target.
  const after = new Chess(e.fen);
  after.move(e.best[0]!);
  const targets = e.arrows.map((a) => a.to);
  for (const a of e.arrows) expect(!!after.get(a.from as Square) || targets.includes(a.from), `${a.from}`).toBe(true);
});
