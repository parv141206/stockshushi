import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";

it("one account: right password only, slows guessing down, sessions end", async () => {
  vi.stubEnv("STOCKSHUSHI_DATA", mkdtempSync(path.join(tmpdir(), "shushi-")));
  vi.stubEnv("STOCKSHUSHI_LOGIN", "1");
  const { login, logout, setAccount, validSession } = await import("./auth");
  const pw = "correct horse 9";
  expect(await login("sam", pw, "a")).toMatchObject({ ok: false }); // no account yet
  await expect(setAccount("sam", "short")).rejects.toThrow(/at least/);
  await setAccount(" Sam ", pw);
  expect(await login("sam", "correct horse 8", "a")).toEqual({ ok: false, waitMs: 0 });
  expect(await login("max", pw, "a")).toMatchObject({ ok: false });
  const r = await login("SAM", pw, "a");
  if (!r.ok) throw new Error("should sign in");
  expect(await validSession(r.token)).toBe(true);
  expect(await validSession(r.token, Date.now() + 31 * 86_400_000)).toBe(false);
  expect(await validSession("x")).toBe(false);
  expect(await validSession(undefined)).toBe(false);
  await logout(r.token);
  expect(await validSession(r.token)).toBe(false);

  const now = Date.now();
  for (let i = 0; i < 4; i++) expect(await login("sam", "nope", "b", now)).toEqual({ ok: false, waitMs: 0 });
  expect(await login("sam", "nope", "b", now)).toMatchObject({ ok: false, waitMs: 30_000 });
  expect((await login("sam", pw, "b", now + 1000)).ok).toBe(false); // even the right one has to wait
  expect((await login("sam", pw, "c", now + 1000)).ok).toBe(true); // others are not locked out
  // After the lock, a burst of guesses still gets a single try.
  const burst = await Promise.all(Array.from({ length: 6 }, () => login("sam", "nope", "b", now + 31_000)));
  expect(burst.filter((r) => !r.ok && r.waitMs === 60_000).length).toBeGreaterThanOrEqual(1);
  const { db } = await import("./db");
  const { loginAttempts } = await import("./db/schema");
  expect((await db.select().from(loginAttempts)).find((r) => r.who === "b")!.tries).toBe(6);
  expect((await login("sam", pw, "b", now + 92_000)).ok).toBe(true);
}, 20_000);
it("the API refuses callers without a session", async () => {
  const { appRouter } = await import("@/server/api/root");
  const { createCaller, createContext } = await import("@/server/api/trpc");
  const all = Object.keys(appRouter._def.procedures);
  expect(all.length).toBeGreaterThan(20);
  const out = createCaller(appRouter)(await createContext(false)) as never as Record<string, Record<string, (x?: unknown) => Promise<unknown>>>;
  for (const p of all) { const [a, b] = p.split(".") as [string, string]; await expect(out[a]![b]!({}), p).rejects.toMatchObject({ code: "UNAUTHORIZED" }); }
});
