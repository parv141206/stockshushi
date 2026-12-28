import { expect, it } from "vitest";
import { openingFamily } from "./opening-family";

it("knows our openings by name and does not mix up look-alikes", () => {
  expect(openingFamily("Queen's Pawn Game: Accelerated London System")).toBe("london");
  expect(openingFamily("Indian Defense: London System")).toBe("london");
  expect(openingFamily("Caro-Kann Defense: Advance Variation")).toBe("caro-kann");
  expect(openingFamily("Sicilian Defense: Najdorf Variation, English Attack")).toBe("sicilian");
  expect(openingFamily("French Defense: King's Indian Attack")).toBe("french");
  for (const other of ["King's Indian Attack", "English Defense", "Grob Opening: London Defense", "Queen's Gambit Declined"]) expect(openingFamily(other)).toBeNull();
});
