import { dayKey } from "@/server/day";
import { db } from "@/server/db";
import { activity } from "@/server/db/schema";

export type ActivityKind = "opening" | "puzzle" | "mistake" | "game" | "review" | "middlegame";

/** Call from every router that completes a piece of training. Drives XP, streak, daily goal and stats. */
export async function logActivity(a: { kind: ActivityKind; xp: number; correct?: boolean; ref?: string }) {
  const at = Date.now();
  await db.insert(activity).values({ ...a, at, day: dayKey(at) });
}
