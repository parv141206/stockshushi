import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

// Never the real database.
process.env.STOCKSHUSHI_DATA = mkdtempSync(path.join(tmpdir(), "shushi-"));

it("round-trips all progress and refuses a broken file without losing data", async () => {
  const { backupSchema, exportAll, importAll } = await import("./backup");
  const { setSettings, getSettings } = await import("./settings");
  const { logActivity } = await import("./activity");
  const { newSrs } = await import("@/lib/srs");
  const { db } = await import("./db");
  const { activity, openingCards } = await import("./db/schema");
  await setSettings({ name: "Tester", elo: 1444 });
  await logActivity({ kind: "puzzle", xp: 5, correct: true, ref: "x" });
  await db.insert(openingCards).values({ course: "london", unit: "u", epd: "e", moves: ["d2d4"], path: [], ...newSrs() });
  const saved = backupSchema.parse(JSON.parse(JSON.stringify(await exportAll())));

  await setSettings({ name: "Someone else" });
  await logActivity({ kind: "game", xp: 15 });
  await importAll(saved);
  expect(await getSettings()).toMatchObject({ name: "Tester", elo: 1444 });
  expect(await exportAll()).toMatchObject({ tables: saved.tables });

  const { xp: _, ...noXp } = saved.tables.activity[0]!;
  expect(backupSchema.safeParse({ ...saved, tables: { ...saved.tables, activity: [noXp] } }).success).toBe(false);
  // Files from before puzzle streaks existed still restore.
  const { streakRuns: _gone, ...older } = saved.tables;
  expect(backupSchema.parse({ ...saved, tables: older }).tables.streakRuns).toEqual([]);
  // Valid row by row, but the same id twice: the whole import must roll back.
  await expect(importAll({ ...saved, tables: { ...saved.tables, activity: [saved.tables.activity[0]!, saved.tables.activity[0]!] } })).rejects.toThrow();
  expect(await db.select().from(activity)).toHaveLength(1);
});
