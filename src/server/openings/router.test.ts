import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, expect, it, vi } from "vitest";

// The user's own database must never be touched by a test.
process.env.STOCKSHUSHI_DATA = mkdtempSync(path.join(tmpdir(), "shushi-openings-"));
vi.mock("@/content/openings", () => {
  const unit = (id: string, moves: string) => ({ id, title: id, goal: "", type: "learn", section: "s", lines: [{ id: "l", name: id, moves, notes: {} }] });
  const COURSES = [
    { slug: "london", name: "London", side: "white", tabiya: "l", units: [unit("one", "d4 d5 Bf4 Nf6 e3"), unit("two", "d4 Nf6 Bf4 g6 Nc3")] },
    { slug: "caro-kann", name: "Caro", side: "black", tabiya: "l", units: [unit("one", "e4 c6 d4 d5")] },
  ];
  return { COURSES, courseBySlug: (s: string) => COURSES.find((c) => c.slug === s) };
});

type Api = Awaited<ReturnType<typeof connect>>;
async function connect() {
  const { caller } = await import("@/server/api/root");
  const { createContext } = await import("@/server/api/trpc");
  return caller(await createContext(true)).openings;
}
let api: Api;
beforeAll(async () => { api = await connect(); });
const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";
const ans = (session: string, uci: string, more = {}) => api.answer({ session, course: "london", epd: start, uci, ms: 5000, ...more });

it("learning creates a card, then only the first answer of a session counts", async () => {
  expect(await ans("session-1", "d2d4", { learned: true })).toMatchObject({ counted: false });
  expect((await api.list())[0]).toMatchObject({ learned: 1, due: 1 });
  expect(await ans("session-1", "e2e4")).toMatchObject({ counted: true, correct: false });
  const { due } = await ans("session-1", "d2d4");
  expect(await ans("session-1", "d2d4")).toEqual({ counted: false, correct: true, due });
  expect(await ans("session-2", "d2d4")).toMatchObject({ counted: true, correct: true });
});
it("walks the path in turns and keeps the best result", async () => {
  expect(await api.continueUnit()).toMatchObject({ course: "london", unit: "one" });
  expect(await api.finishUnit({ course: "london", unit: "one", correct: 9, total: 10 })).toMatchObject({ stars: 2, newBest: true });
  expect(await api.finishUnit({ course: "london", unit: "one", correct: 1, total: 10 })).toMatchObject({ stars: 1, newBest: false });
  expect((await api.course({ slug: "london" })).path.map((u) => [u.stars, u.status])).toEqual([[2, "done"], [0, "current"]]);
  expect(await api.continueUnit()).toMatchObject({ course: "caro-kann", unit: "one" });
});
it("adds a branch as due cards and removes only what it brought in", async () => {
  const moves = ["d2d4", "d7d5", "c1f4", "c7c5", "e2e3"];
  const { id } = await api.addLine({ course: "london", name: "Against 2...c5", moves });
  expect(await api.addLine({ course: "london", name: "again", moves })).toEqual({ id, added: false });
  const due = await api.due({});
  expect(due.reps.map((r) => [r.line.name, r.ask])).toContainEqual(["Against 2...c5", expect.arrayContaining([4])]);
  expect((await api.startUnit({ course: "london", unit: "my-lines" })).lines).toHaveLength(1);
  await expect(api.addLine({ course: "london", name: "bad", moves: ["d2d4", "d7d5"] })).rejects.toThrow("your own move");
  await expect(api.addLine({ course: "london", name: "bad", moves: ["d2d5", "d7d5", "a2a3"] })).rejects.toThrow("not legal");
  const learned = async () => (await api.list())[0]!.learned;
  expect(await learned()).toBe(3);
  await api.removeLine({ id });
  expect(await learned()).toBe(2);
});
