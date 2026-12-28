import { toSteps, type PlayLine } from "@/lib/chess/course-tree";
import type { Color } from "@/lib/chess/types";

/** One run on the board: play `line`, ask the steps in `ask`, play everything else for the user. */
export interface Rep { line: PlayLine; ask: number[] }

/** Cards on the same line are asked in one run, so a review feels like playing on, not like flash cards. */
export function planReps(epds: string[], lines: PlayLine[]): { reps: Rep[]; orphans: string[] } {
  const left = new Set(epds);
  const reps: Rep[] = [], orphans: string[] = [];
  const asked = (l: PlayLine) => l.steps.flatMap((s, i) => (s.mine && left.has(s.epd) ? [i] : []));
  for (const e of epds) {
    if (!left.has(e)) continue;
    let best: Rep | null = null;
    for (const line of lines) {
      if (!line.steps.some((s) => s.epd === e)) continue;
      const ask = asked(line);
      if (!best || ask.length > best.ask.length) best = { line, ask };
    }
    if (!best) { orphans.push(e); left.delete(e); continue; }
    for (const i of best.ask) left.delete(best.line.steps[i]!.epd);
    reps.push(best);
  }
  return { reps, orphans };
}

/** Round-robin across courses: a, b, c, a, b, ... Mixing openings is harder and sticks better. */
export function interleave<T>(groups: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; groups.some((g) => i < g.length); i++) for (const g of groups) if (i < g.length) out.push(g[i]!);
  return out;
}

/** A card whose position left the course still has its own path and answer, so it stays reviewable. */
export function orphanRep(card: { course: string; unit: string; path: string[]; moves: string[] }, courseName: string): Rep {
  const side: Color = card.path.length % 2 ? "black" : "white";
  const steps = toSteps([...card.path, card.moves[0]!], side);
  steps.at(-1)!.accept = card.moves;
  return { line: { key: `card/${card.path.join("")}`, course: card.course, courseName, side, unit: card.unit, name: "From an earlier version", steps }, ask: [steps.length - 1] };
}
