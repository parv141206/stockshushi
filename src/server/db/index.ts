import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import * as refSchema from "./ref-schema";

const dir = process.env.STOCKSHUSHI_DATA ?? path.join(process.cwd(), "data");
/** Online the user's progress lives in Turso, which is SQLite over the network. Puzzles and book stay a file either way. */
const cloud = process.env.TURSO_DATABASE_URL;

function open() {
  if (process.env.VERCEL && !cloud && process.env.NEXT_PHASE !== "phase-production-build") throw new Error("TURSO_DATABASE_URL is missing.");
  if (!process.env.VERCEL) mkdirSync(dir, { recursive: true });
  const client = createClient(cloud ? { url: cloud, authToken: process.env.TURSO_AUTH_TOKEN } : { url: `file:${path.join(dir, "stockshushi.db")}` });
  const refClient = createClient({ url: `file:${path.join(dir, "reference.db")}` });
  const db = drizzle(client, { schema });
  const ref = drizzle(refClient, { schema: refSchema });
  const migrateNow = () => migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  // `next build` loads this file in several workers at once. It must not touch the user's data; the server migrates when it starts.
  // Online many servers start at once, so there the deploy migrates (scripts/vercel-build.ts).
  const ready = cloud || process.env.NEXT_PHASE === "phase-production-build" ? Promise.resolve() : migrateNow();
  return { db, ref, ready, migrateNow };
}

const g = globalThis as unknown as { __shushi?: ReturnType<typeof open> };
const handle = (g.__shushi ??= open());

/** User state. */
export const db = handle.db;
/** Read-only reference data: puzzles, opening book, opening names. */
export const ref = handle.ref;
/** Resolves once migrations have run. The tRPC context awaits it. */
export const dbReady = handle.ready;
export const migrateNow = handle.migrateNow;
