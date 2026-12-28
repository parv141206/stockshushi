import { createEmptyCard, fsrs, Rating, type Card, type Grade } from "ts-fsrs";

const scheduler = fsrs({ request_retention: 0.9, enable_fuzz: true, maximum_interval: 365 });

export type SrsColumns = {
  due: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: number;
  card: Record<string, unknown> | null;
  lastReview: number | null;
};

const toColumns = (c: Card): SrsColumns => ({
  due: c.due.getTime(),
  stability: c.stability,
  difficulty: c.difficulty,
  reps: c.reps,
  lapses: c.lapses,
  state: c.state,
  card: JSON.parse(JSON.stringify(c)) as Record<string, unknown>,
  lastReview: c.last_review ? new Date(c.last_review).getTime() : null,
});

export const newSrs = (now = Date.now()): SrsColumns => toColumns(createEmptyCard(new Date(now)));

function fromColumns(row: SrsColumns): Card {
  if (!row.card) return createEmptyCard(new Date(row.due));
  const c = row.card as unknown as Card;
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined };
}

export type Outcome = "again" | "hard" | "good" | "easy";
const GRADE: Record<Outcome, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };

/** again = wrong, hard = right after a hint or retry, good = right, easy = right and fast. */
export function gradeSrs(row: SrsColumns, outcome: Outcome, now = Date.now()): SrsColumns {
  return toColumns(scheduler.next(fromColumns(row), new Date(now), GRADE[outcome]).card);
}
