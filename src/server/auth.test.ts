import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";

it("one account: right password only, slows guessing down, sessions end", async () => {
  vi.stubEnv("STOCKSHUSHI_DATA", mkdtempSync(path.join(tmpdir(), "shushi-")));
  vi.stubEnv("STOCKSHUSHI_LOGIN", "1");
  const { login, logout, setAccount, sessionUser } = await import("./auth");
  const pw = "correct horse 9";
  expect(await login("sam", pw, "a")).toMatchObject({ ok: false }); // no account yet
  await expect(setAccount("sam", "short")).rejects.toThrow(/at least/);
  await setAccount(" Sam ", pw);
  expect(await login("sam", "correct horse 8", "a")).toEqual({ ok: false, waitMs: 0 });
  expect(await login("max", pw, "a")).toMatchObject({ ok: false });
  const r = await login("SAM", pw, "a");
  if (!r.ok) throw new Error("should sign in");
  expect(await sessionUser(r.token)).toBe(1);
  expect(await sessionUser(r.token, Date.now() + 31 * 86_400_000)).toBe(null);
  expect(await sessionUser("x")).toBe(null);
  expect(await sessionUser(undefined)).toBe(null);
  await logout(r.token);
  expect(await sessionUser(r.token)).toBe(null);

  const now = Date.now();
  for (let i = 0; i < 4; i++) expect(await login("sam", "nope", "b", now)).toEqual({ ok: false, waitMs: 0 });
  expect(await login("sam", "nope", "b", now)).toMatchObject({ ok: false, waitMs: 30_000 });
  expect((await login("sam", pw, "b", now + 1000)).ok).toBe(false); // even the right one has to wait
  expect((await login("sam", pw, "c", now + 1000)).ok).toBe(true); // others are not locked out
  // After the lock, a burst of guesses still gets a single try.
  const burst = await Promise.all(Array.from({ length: 6 }, () => login("sam", "nope", "b", now + 31_000)));
  expect(burst.filter((r) => !r.ok && r.waitMs === 60_000).length).toBeGreaterThanOrEqual(1);
  const { loginDb: db } = await import("./db");
  const { loginAttempts } = await import("./db/schema");
  expect((await db.select().from(loginAttempts)).find((r) => r.who === "b")!.tries).toBe(6);
  expect((await login("sam", pw, "b", now + 92_000)).ok).toBe(true);
}, 20_000);
it("a second account signs in on its own and never sees the first one's data", async () => {
  const { accountIdFor, login, sessionUser, setAccount } = await import("./auth");
  const { appRouter } = await import("@/server/api/root");
  const { createCaller, createContext } = await import("@/server/api/trpc");
  const { asUser, db, loginDb } = await import("./db");
  const pw = "another horse 9";
  const id = await accountIdFor("Kim");
  expect(id).toBe(2);
  await setAccount("Kim", pw, id);
  expect(await accountIdFor("kim")).toBe(2);
  await expect(setAccount("kim", pw)).rejects.toThrow(/Another account/);
  expect(await login("sam", pw, "z")).toMatchObject({ ok: false });
  const r = await login("kim", pw, "z");
  if (!r.ok) throw new Error("should sign in");
  expect(await sessionUser(r.token)).toBe(2);

  const sam = createCaller(appRouter)(await createContext(1)), kim = createCaller(appRouter)(await createContext(2));
  const pgn = (white: string) => `[White "${white}"]\n[Black "x \`settings\`"]\n\n1. e4 e5 2. Nf3 *`;
  const [a, b] = await Promise.all([sam.games.importPgn({ pgn: pgn("sam"), myColor: "white" }), kim.games.importPgn({ pgn: pgn("kim"), myColor: "white" })]);
  expect([a, b]).toMatchObject([{ added: 1, bad: 0 }, { added: 1, bad: 0 }]);
  await Promise.all([sam.settings.set({ elo: 1500 }), kim.settings.set({ elo: 700 })]);
  expect((await sam.games.list()).map((g) => g.white)).toEqual(["sam"]);
  expect((await kim.games.list()).map((g) => g.white)).toEqual(["kim"]);
  await expect(kim.games.get({ id: a.id! })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await kim.games.get({ id: b.id! })).pgn).toContain("`settings`"); // values are never rewritten
  expect([(await sam.settings.get()).elo, (await kim.settings.get()).elo]).toEqual([1500, 700]);
  // A restore is a transaction that empties every table: only their own.
  const empty = await kim.progress.backup();
  await kim.progress.restore({ ...empty, tables: { ...empty.tables, games: [] } } as never);
  expect([(await sam.games.list()).length, (await kim.games.list()).length]).toEqual([1, 0]);

  expect(() => db.select()).toThrow(/asUser/);
  expect(asUser(2, () => db.select())).toBeTruthy();
  const tables = (await loginDb.all<{ name: string }>("select name from sqlite_master where type = 'table'")).map((t) => t.name);
  expect(tables).toEqual(expect.arrayContaining(["games", "u2_games", "u2___drizzle_migrations"]));
}, 20_000);
it("the API refuses callers without a session", async () => {
  const { appRouter } = await import("@/server/api/root");
  const { createCaller, createContext } = await import("@/server/api/trpc");
  const all = Object.keys(appRouter._def.procedures);
  expect(all.length).toBeGreaterThan(20);
  const out = createCaller(appRouter)(await createContext(null)) as never as Record<string, Record<string, (x?: unknown) => Promise<unknown>>>;
  for (const p of all) { const [a, b] = p.split(".") as [string, string]; await expect(out[a]![b]!({}), p).rejects.toMatchObject({ code: "UNAUTHORIZED" }); }
});
