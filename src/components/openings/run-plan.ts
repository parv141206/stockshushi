import type { PlayLine } from "@/lib/chess/course-tree";
import { pickLine, type Replies, type Strength } from "./select";

export type RunKind = "learn" | "drill" | "recall" | "review";
/** One trip over the board: ask the steps in `ask`, play the rest for the user. */
export interface Run { kind: RunKind; line: PlayLine; ask: number[] }
/** Decides what to play next. `miss` brings a position back a little later in the same session. */
export interface RunPlan {
  next: () => Run | null;
  miss: (run: Run, step: number) => void;
  learned: (epd: string) => void;
  /** The user already knows this line: test it instead of teaching it. */
  skipLearn: (run: Run) => Run;
  progress: () => number;
}

/** Positions this solid are played for the user at the start of a line, so a rep gets to the point. */
const SOLID = 0.5;
const myTurns = (l: PlayLine) => l.steps.flatMap((s, i) => (s.mine ? [i] : []));

function withRetries(pull: () => Run | null, left: () => number) {
  const retries: { run: Run; wait: number }[] = [];
  let done = 0;
  return {
    next(): Run | null {
      const ready = retries.findIndex((r) => r.wait-- <= 0);
      const run = ready >= 0 ? retries.splice(ready, 1)[0]!.run : pull() ?? retries.shift()?.run ?? null;
      if (run) done++;
      return run;
    },
    miss(run: Run, step: number) {
      const epd = run.line.steps[step]!.epd;
      if (!retries.some((r) => r.run.line.steps[r.run.ask[0]!]!.epd === epd)) retries.push({ run: { kind: "recall", line: run.line, ask: [step] }, wait: 1 });
    },
    /** The run being played counts as open. */
    progress: () => Math.max(0, done - 1) / Math.max(1, done + left() + retries.length),
  };
}

/** Learn each new line, test it at once, then mixed runs where common and weak branches come up most. */
export function unitPlan(data: { lines: PlayLine[]; extra: PlayLine[]; replies: Replies; strength: Strength }, rng: () => number = Math.random): RunPlan {
  const strength = { ...data.strength };
  const fresh = (l: PlayLine) => l.steps.flatMap((s, i) => (s.mine && strength[s.epd] === undefined ? [i] : []));
  let open = data.lines;
  let bonus = Math.max(1, Math.ceil(data.lines.length / 2)) + Math.min(3, data.extra.length);
  let testNow: PlayLine | null = null;
  let last: PlayLine | null = null;

  const drill = (line: PlayLine): Run => {
    open = open.filter((l) => l !== line);
    last = line;
    const turns = myTurns(line);
    const from = turns.findIndex((i) => (strength[line.steps[i]!.epd] ?? 0) < SOLID);
    return { kind: "drill", line, ask: from > 0 ? turns.slice(from) : turns };
  };
  const pull = (): Run | null => {
    if (testNow) { const l = testNow; testNow = null; return drill(l); }
    const line = open.find((l) => fresh(l).length);
    if (line) { testNow = line; return { kind: "learn", line, ask: fresh(line) }; }
    if (open.length) return drill(pickLine(open, data.replies, strength, rng)!);
    if (bonus-- > 0) {
      const pool = [...data.lines, ...data.extra];
      return drill(pickLine(pool.length > 1 ? pool.filter((l) => l !== last) : pool, data.replies, strength, rng)!);
    }
    return null;
  };
  const base = withRetries(pull, () => open.length + open.filter((l) => fresh(l).length).length + Math.max(0, bonus));
  return {
    ...base,
    miss: (run, step) => { strength[run.line.steps[step]!.epd] = 0; base.miss(run, step); },
    learned: (epd) => { strength[epd] ??= 0; },
    skipLearn: (run) => { testNow = null; for (const s of run.line.steps) if (s.mine) strength[s.epd] ??= 0; return drill(run.line); },
  };
}

export function reviewPlan(reps: { line: PlayLine; ask: number[] }[]): RunPlan {
  let i = 0;
  return { ...withRetries(() => (i < reps.length ? { kind: "review", ...reps[i++]! } : null), () => reps.length - i), learned: () => undefined, skipLearn: (r) => r };
}
