import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { eq, lt, lte, sql } from "drizzle-orm";
import { db, dbReady } from "@/server/db";
import { account, loginAttempts, sessions } from "@/server/db/schema";

/**
 * One account, made with `pnpm account`. There is no sign-up page, so nobody else can claim it.
 * Online the login is always on, also when no account exists yet: then nobody gets in.
 */
export const loginRequired = !!process.env.VERCEL || !!process.env.TURSO_DATABASE_URL || process.env.STOCKSHUSHI_LOGIN === "1";
export const COOKIE = process.env.VERCEL ? "__Host-shushi" : "shushi";
export const SESSION_DAYS = 30;
export const MIN_PASSWORD = 10;
const FREE_TRIES = 5, LOCK_MS = 30_000, MAX_WAIT_MS = 15 * 60_000;

const N = 2 ** 16, R = 8, P = 1;
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, 32, { N, r: R, p: P, maxmem: 256 * N * R }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(password, salt)).toString("base64")}`;
}
async function matches(password: string, stored: string) {
  const [salt, key] = stored.split(".").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derive(password, salt!), key!);
}

/** Creates or replaces the one account and signs every device out. */
export async function setAccount(username: string, password: string) {
  if (!username.trim()) throw new Error("The username is empty.");
  if (password.length < MIN_PASSWORD) throw new Error(`The password needs at least ${MIN_PASSWORD} characters.`);
  await dbReady;
  const row = { username: username.trim().toLowerCase(), hash: await hashPassword(password) };
  await db.insert(account).values({ id: 1, ...row }).onConflictDoUpdate({ target: account.id, set: row });
  await db.delete(sessions);
  await db.delete(loginAttempts);
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export type LoginResult = { ok: true; token: string } | { ok: false; waitMs: number };

/** Every try is counted before the password is checked, so parallel guesses cannot slip past the limit. */
export async function login(username: string, password: string, who: string, now = Date.now()): Promise<LoginResult> {
  await dbReady;
  await db.delete(loginAttempts).where(lt(loginAttempts.at, now - 24 * 3600_000));
  // Counting the try and setting the lock is one statement, and it only applies while no lock is running.
  const tries = sql`(${loginAttempts.tries} + 1)`;
  const [row] = await db.insert(loginAttempts).values({ who, tries: 1, until: 0, at: now }).onConflictDoUpdate({
    target: loginAttempts.who,
    set: { tries, at: now, until: sql`case when ${tries} < ${FREE_TRIES} then 0 else ${now} + min(${MAX_WAIT_MS}, ${LOCK_MS} << min(${tries} - ${FREE_TRIES}, 10)) end` },
    setWhere: lte(loginAttempts.until, now),
  }).returning();
  if (!row) {
    const [lock] = await db.select().from(loginAttempts).where(eq(loginAttempts.who, who));
    return { ok: false, waitMs: Math.max(1000, (lock?.until ?? now) - now) };
  }
  const waitMs = Math.max(0, row.until - now);

  const [acc] = await db.select().from(account);
  // The same work with or without an account, so the answer time gives nothing away.
  const good = await matches(password, acc?.hash ?? DUMMY);
  if (!acc || !good || acc.username !== username.trim().toLowerCase()) return { ok: false, waitMs };
  await db.delete(loginAttempts).where(eq(loginAttempts.who, who));
  await db.delete(sessions).where(lt(sessions.expires, now));
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({ id: digest(token), expires: now + SESSION_DAYS * 86_400_000 });
  return { ok: true, token };
}
const DUMMY = `${Buffer.alloc(16).toString("base64")}.${Buffer.alloc(32).toString("base64")}`;

export async function logout(token: string | undefined) {
  if (token) await db.delete(sessions).where(eq(sessions.id, digest(token)));
}

export async function validSession(token: string | undefined, now = Date.now()) {
  if (!loginRequired) return true;
  if (!token) return false;
  await dbReady;
  const [s] = await db.select().from(sessions).where(eq(sessions.id, digest(token)));
  return !!s && s.expires > now;
}
