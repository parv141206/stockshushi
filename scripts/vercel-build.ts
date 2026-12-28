/** What Vercel runs instead of `next build`: fetch the big files, update the tables, build. */
import { spawnSync } from "node:child_process";
import { fetchReference } from "./fetch-reference";
import { setupEngine } from "./setup-engine";

await Promise.all([setupEngine(), fetchReference()]);
if (process.env.VERCEL_ENV === "production") {
  if (!process.env.TURSO_DATABASE_URL) throw new Error("TURSO_DATABASE_URL is missing. Connect a Turso database to this project first.");
  const { migrateNow } = await import("../src/server/db");
  await migrateNow();
  console.log("Database tables: up to date");
}
process.exit(spawnSync("pnpm", ["exec", "next", "build"], { stdio: "inherit" }).status ?? 1);
