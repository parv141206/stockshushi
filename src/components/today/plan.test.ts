import { expect, it } from "vitest";
import { buildPlan, greeting, type GreetingFacts, type TodayFacts } from "./plan";

const empty: TodayFacts = { reviews: { left: 0, done: 0 }, mistakes: { left: 0, done: 0 }, units: 0, puzzles: 0, games: 0 };
const next = { course: "london", courseName: "London", unit: "u1", unitTitle: "First moves" };
const ids = (f: Partial<TodayFacts>) => buildPlan({ ...empty, ...f }, next, true).map((s) => `${s.id}${s.done ? "+" : ""}`).join(" ");

it("shows only steps that have work, in order", () => {
  expect(ids({})).toBe("unit puzzles game");
  expect(ids({ reviews: { left: 3, done: 0 }, mistakes: { left: 2, done: 0 } })).toBe("reviews unit puzzles mistakes game");
  expect(ids({ reviews: { left: 0, done: 3 }, units: 1, puzzles: 12, games: 1 })).toBe("reviews+ unit+ puzzles+ game+");
});
it("caps a backlog", () => {
  const s = buildPlan({ ...empty, reviews: { left: 300, done: 10 } }, null, true)[0]!;
  expect(s).toMatchObject({ done: false, detail: "30 positions to go", progress: 0.25 });
  expect(ids({ reviews: { left: 260, done: 40 } })).toContain("reviews+");
});
it("greets by what really happened", () => {
  const g: GreetingFacts = { name: "Sam", streak: 0, todayXp: 0, dailyXp: 60, totalXp: 0, lastDay: null, today: "2026-03-10", hour: 9, planDone: false };
  expect(greeting(g).title).toContain("Welcome back");
  expect(greeting({ ...g, streak: 4, totalXp: 300, lastDay: "2026-03-09", hour: 20 }).title).toContain("4 day streak");
  expect(greeting({ ...g, totalXp: 300, lastDay: "2026-03-01" }).text).toContain("9 days");
  expect(greeting({ ...g, totalXp: 300, todayXp: 60, lastDay: null }).title).toContain("Goal reached");
});
