import type { Mood } from "@/components/mascot/shushi";

export interface TodayFacts {
  reviews: { left: number; done: number };
  mistakes: { left: number; done: number };
  units: number;
  puzzles: number;
  games: number;
}
export interface PlanStep { id: "reviews" | "unit" | "puzzles" | "mistakes" | "game"; title: string; detail: string; href: string; done: boolean; /** 0..1 */ progress: number }

export const PUZZLES = 10;
/** A long absence must not turn into a wall of cards, so a day never asks for more than this. */
export const MAX_REVIEWS = 40;
export const MAX_MISTAKES = 10;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Steps appear only when there is something to do in them. About half openings, half tactics and own mistakes. */
export function buildPlan(f: TodayFacts, next: { course: string; courseName: string; unit: string; unitTitle: string } | null, hasCourses: boolean): PlanStep[] {
  const steps: PlanStep[] = [];
  const drill = (id: "reviews" | "mistakes", d: { left: number; done: number }, max: number, title: string, thing: string, href: string) => {
    if (!d.left && !d.done) return;
    const goal = Math.min(max, d.left + d.done);
    const done = d.left === 0 || d.done >= max;
    steps.push({ id, title, href, done, progress: Math.min(1, d.done / goal), detail: done ? `${plural(d.done, thing)} done today` : `${plural(goal - d.done, thing)} to go` });
  };
  drill("reviews", f.reviews, MAX_REVIEWS, "Refresh your openings", "position", "/review");
  if (next || f.units) {
    steps.push({ id: "unit", title: f.units ? "Learn something new" : `Learn: ${next!.unitTitle}`, detail: f.units ? `${plural(f.units, "unit")} finished today` : next!.courseName, href: next ? `/openings/${next.course}/${next.unit}` : "/openings", done: f.units > 0, progress: f.units ? 1 : 0 });
  } else if (!hasCourses) {
    steps.push({ id: "unit", title: "Pick an opening", detail: "Choose what you want to play as White and Black", href: "/openings", done: false, progress: 0 });
  }
  steps.push({ id: "puzzles", title: "Solve ten puzzles", detail: `${Math.min(f.puzzles, PUZZLES)} of ${PUZZLES}`, href: "/puzzles", done: f.puzzles >= PUZZLES, progress: Math.min(1, f.puzzles / PUZZLES) });
  drill("mistakes", f.mistakes, MAX_MISTAKES, "Fix your own mistakes", "mistake", "/mistakes");
  steps.push({ id: "game", title: "Play one game", detail: f.games ? `${plural(f.games, "game")} played today` : "Put it to use against a human-like opponent", href: "/play", done: f.games > 0, progress: f.games ? 1 : 0 });
  return steps;
}

export interface GreetingFacts { name: string; streak: number; todayXp: number; dailyXp: number; totalXp: number; lastDay: string | null; today: string; hour: number; planDone: boolean }

export function greeting(g: GreetingFacts): { mood: Mood; title: string; text: string } {
  const hi = g.name ? `, ${g.name}` : "";
  const part = g.hour < 5 ? "Still up" : g.hour < 12 ? "Good morning" : g.hour < 18 ? "Good afternoon" : "Good evening";
  const left = g.dailyXp - g.todayXp;
  const goal = left <= 0;
  if (goal && g.planDone) return { mood: "cheer", title: `All done${hi}!`, text: "The whole plan is finished and the goal is met. Anything more is dessert." };
  if (goal) return { mood: "cheer", title: `Goal reached${hi}!`, text: `${g.todayXp} XP today. The streak is safe. The rest of the plan is there if you want it.` };
  if (g.planDone) return { mood: "cheer", title: `Plan finished${hi}!`, text: `Everything on the list is done. ${left} XP more would meet your daily goal.` };
  if (g.totalXp === 0 && !g.lastDay) return { mood: "happy", title: `Welcome back to the board${hi}`, text: "You have played these openings before, so this is remembering, not starting over. Shall we wake them up?" };
  if (g.todayXp > 0) return { mood: "happy", title: `Nice start${hi}`, text: `${left} XP to go today. Next one is ready.` };
  if (g.streak > 0 && g.hour >= 18) return { mood: "wow", title: `Your ${g.streak} day streak is waiting${hi}`, text: "It ends at midnight. One small step is enough to keep it." };
  const away = g.lastDay ? Math.round((Date.parse(g.today) - Date.parse(g.lastDay)) / 86_400_000) : 0;
  if (away > 1) return { mood: "happy", title: `Good to see you again${hi}`, text: `It has been ${away} days. No lecture. We start with what you were about to forget.` };
  return { mood: "happy", title: `${part}${hi}`, text: g.streak > 0 ? `Day ${g.streak + 1} of your streak starts with one move.` : "Here is what I would do today." };
}
