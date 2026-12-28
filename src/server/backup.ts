import { getTableColumns } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { settingsSchema } from "@/lib/settings";
import { db, dbReady } from "@/server/db";
import * as schema from "@/server/db/schema";

const TABLES = {
  settings: schema.settings, openingCards: schema.openingCards, unitProgress: schema.unitProgress, customLines: schema.customLines,
  games: schema.games, mistakes: schema.mistakes, puzzleAttempts: schema.puzzleAttempts, streakRuns: schema.streakRuns, activity: schema.activity,
} satisfies Record<string, SQLiteTable>;
type Name = keyof typeof TABLES;
const names = Object.keys(TABLES) as Name[];

/** `streakRuns` came later, so older backup files do not have it. Row checks come from the table definitions, so a new column needs no change here. Unknown keys are dropped. */
function rowSchema(table: SQLiteTable) {
  return z.object(Object.fromEntries(Object.entries(getTableColumns(table)).map(([key, c]) => {
    const type: z.ZodType = c.dataType === "number" ? z.number() : c.dataType === "boolean" ? z.boolean() : c.dataType === "string" ? z.string() : z.unknown().refine((v) => v !== undefined && (v !== null || !c.notNull), "missing");
    return [key, c.notNull ? type : type.nullish()];
  })));
}

export const backupSchema = z.object({
  app: z.literal("stockshushi"),
  version: z.literal(1),
  exportedAt: z.number(),
  tables: z.object(Object.fromEntries(names.map((n) => [n, n === "streakRuns" ? z.array(rowSchema(TABLES[n])).default([]) : z.array(rowSchema(TABLES[n]))])) as unknown as Record<Name, z.ZodType<Record<string, unknown>[]>>),
}).superRefine((b, ctx) => {
  const known = Object.fromEntries(b.tables.settings.map((r) => [String(r.key), r.value]));
  if (!settingsSchema.partial().safeParse(known).success) ctx.addIssue({ code: "custom", message: "The settings in this file are not valid." });
});
export type Backup = z.infer<typeof backupSchema>;

export async function exportAll(): Promise<Backup> {
  await dbReady;
  const tables = {} as Backup["tables"];
  for (const n of names) tables[n] = await db.select().from(TABLES[n] as SQLiteTable);
  return { app: "stockshushi", version: 1, exportedAt: Date.now(), tables };
}

export async function importAll(b: Backup) {
  await dbReady;
  await db.transaction(async (tx) => {
    for (const n of names) {
      const table = TABLES[n] as SQLiteTable;
      await tx.delete(table);
      const rows = b.tables[n];
      for (let i = 0; i < rows.length; i += 100) await tx.insert(table).values(rows.slice(i, i + 100));
    }
  });
  return Object.fromEntries(names.map((n) => [n, b.tables[n].length])) as Record<Name, number>;
}
