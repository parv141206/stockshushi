import { db } from "@/server/db";
import { activity } from "@/server/db/schema";

export type ActivityKind = "opening" | "puzzle" | "mistake" | "game" | "review" | "middlegame";

/** Local calendar day (this app runs on the user's own machine). */
export function dayKey(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Call from every router that completes a piece of training. Drives XP, streak, daily goal and stats. */
export async function logActivity(a: { kind: ActivityKind; xp: number; correct?: boolean; ref?: string }) {
  const at = Date.now();
  await db.insert(activity).values({ ...a, at, day: dayKey(at) });
}
