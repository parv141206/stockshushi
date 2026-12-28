import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "@/lib/settings";
import { db, dbReady } from "@/server/db";
import { settings } from "@/server/db/schema";

export async function getSettings(): Promise<Settings> {
  await dbReady;
  const rows = await db.select().from(settings);
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const parsed = settingsSchema.partial().safeParse(stored);
  return { ...DEFAULT_SETTINGS, ...(parsed.success ? parsed.data : {}) };
}

export async function setSettings(patch: Partial<Settings>): Promise<Settings> {
  await dbReady;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  return getSettings();
}
