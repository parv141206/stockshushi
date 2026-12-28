import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import * as refSchema from "./ref-schema";

const dir = process.env.STOCKSHUSHI_DATA ?? path.join(process.cwd(), "data");
mkdirSync(dir, { recursive: true });

function open() {
  const client = createClient({ url: `file:${path.join(dir, "stockshushi.db")}` });
  const refClient = createClient({ url: `file:${path.join(dir, "reference.db")}` });
  const db = drizzle(client, { schema });
  const ref = drizzle(refClient, { schema: refSchema });
  // `next build` loads this file in several workers at once. It must not touch the user's data; the server migrates when it starts.
  const ready = process.env.NEXT_PHASE === "phase-production-build" ? Promise.resolve() : migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { db, ref, ready };
}

const g = globalThis as unknown as { __shushi?: ReturnType<typeof open> };
const handle = (g.__shushi ??= open());

/** User state. */
export const db = handle.db;
/** Read-only reference data: puzzles, opening book, opening names. */
export const ref = handle.ref;
/** Resolves once migrations have run. The tRPC context awaits it. */
export const dbReady = handle.ready;
