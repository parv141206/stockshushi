import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOARDS, PIECES, themeVars, THEMES } from "./themes";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe.each(THEMES)("theme $name", (t) => {
  // Read what the page really gets, status colours included.
  const vars = themeVars(t.id, "theme");
  it.each([0, 1])("text is readable (0 light, 1 dark): %i", (m) => {
    const c = (name: string) => vars[`--${name}`]!.match(/#[0-9a-f]{6}/g)![m]!;
    const pairs = [
      ...["ink", "ink2", "ink3", "accent"].flatMap((f) => ["bg", "panel", "raised"].map((b) => [f, b])),
      ["ink", "accent-soft"], ["ink2", "accent-soft"], ["accent", "accent-soft"], ["accent-ink", "accent"],
      ...["good", "warn", "bad"].flatMap((f) => [[f, "raised"], [f, `${f}-soft`]]),
    ] as [string, string][];
    const low = pairs.map(([f, b]) => `${f} on ${b}: ${ratio(c(f), c(b)).toFixed(2)}`).filter((_, i) => ratio(c(pairs[i]![0]), c(pairs[i]![1])) < 4.5);
    expect(low).toEqual([]);
  });
});

it("board squares differ and leave room for both piece colours", () => {
  for (const b of [...THEMES.map((t) => ({ light: t.boardLight, dark: t.boardDark })), ...Object.values(BOARDS)]) {
    expect(ratio(b.light, b.dark)).toBeGreaterThan(1.9);
    // White pieces need the dark square, black outlines need both.
    expect(ratio("#ffffff", b.dark)).toBeGreaterThan(2.2);
    expect(ratio("#1a1a1a", b.dark)).toBeGreaterThan(3);
  }
});

it("every piece set on offer is complete", () => {
  const all = ["w", "b"].flatMap((c) => [..."KQRBNP"].map((p) => `${c}${p}.svg`));
  for (const id of Object.keys(PIECES)) {
    expect(readdirSync(`public/pieces/${id}`)).toEqual(expect.arrayContaining(all));
    expect(readFileSync(`public/pieces/${id}/wK.svg`, "utf8")).toContain("<svg");
  }
});
