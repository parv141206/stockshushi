import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { ne } from "drizzle-orm";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import * as refSchema from "./ref-schema";
import { clientFor } from "./tenant";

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
  const update = (d: typeof db) => migrate(d, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const others = new Map<number, typeof db>();
  const dbOf = (id: number) => {
    if (id === 1) return db;
    let d = others.get(id);
    if (!d) others.set(id, (d = drizzle(clientFor(client, id), { schema })));
    return d;
  };
  /** Creates or updates the tables of one account. */
  const migrateFor = (id: number) => update(dbOf(id));
  const migrateNow = async () => {
    await update(db);
    for (const { id } of await db.select({ id: schema.account.id }).from(schema.account).where(ne(schema.account.id, 1))) await migrateFor(id);
  };
  // `next build` loads this file in several workers at once. It must not touch the user's data; the server migrates when it starts.
  // Online many servers start at once, so there the deploy migrates (scripts/vercel-build.ts).
  const ready = cloud || process.env.NEXT_PHASE === "phase-production-build" ? Promise.resolve() : migrateNow();
  return { db, dbOf, ref, ready, migrateNow, migrateFor, user: new AsyncLocalStorage<number>() };
}

const g = globalThis as unknown as { __shushi?: ReturnType<typeof open> };
const handle = (g.__shushi ??= open());

/** Runs `fn` with `db` pointing at this account's own tables. */
export const asUser = <T,>(id: number, fn: () => T): T => handle.user.run(id, fn);
const needsUser = !!process.env.VERCEL || !!cloud || process.env.STOCKSHUSHI_LOGIN === "1";
function current() {
  const id = handle.user.getStore();
  // Never fall back to somebody's data because a caller forgot to say who is asking.
  if (id === undefined && needsUser) throw new Error("No account: wrap this in asUser().");
  return handle.dbOf(id ?? 1);
}
/** State of the signed-in user. Without a login that is always account 1. */
export const db = new Proxy(handle.db, {
  get(_, key) {
    const d = current();
    const value = Reflect.get(d, key, d) as unknown;
    return typeof value === "function" ? value.bind(d) : value;
  },
});
/** Accounts and sessions only. They are the same for everyone. */
export const loginDb = handle.db;
/** Read-only reference data: puzzles, opening book, opening names. */
export const ref = handle.ref;
/** Resolves once migrations have run. The tRPC context awaits it. */
export const dbReady = handle.ready;
export const migrateNow = handle.migrateNow;
export const migrateFor = handle.migrateFor;
