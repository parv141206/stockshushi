import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { GameReview } from "@/lib/chess/types";

/** User state: data/stockshushi.db. Never deleted by scripts. Times are epoch milliseconds. */

const srs = {
  due: integer("due").notNull(),
  stability: real("stability").notNull().default(0),
  difficulty: real("difficulty").notNull().default(0),
  reps: integer("reps").notNull().default(0),
  lapses: integer("lapses").notNull().default(0),
  /** ts-fsrs State: 0 new, 1 learning, 2 review, 3 relearning */
  state: integer("state").notNull().default(0),
  /** Full ts-fsrs card as JSON; the columns above are for querying. */
  card: text("card", { mode: "json" }).$type<Record<string, unknown>>(),
  lastReview: integer("last_review"),
};

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>().notNull(),
});

/** One card per position where it is MY move, per course. `epd` is the FEN without the move counters. */
export const openingCards = sqliteTable(
  "opening_cards",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    course: text("course").notNull(),
    unit: text("unit").notNull(),
    epd: text("epd").notNull(),
    /** UCI moves accepted here, main move first. */
    moves: text("moves", { mode: "json" }).$type<string[]>().notNull(),
    /** UCI moves from the start position that lead here. */
    path: text("path", { mode: "json" }).$type<string[]>().notNull(),
    ...srs,
  },
  (t) => [uniqueIndex("opening_card_uq").on(t.course, t.epd), index("opening_card_due").on(t.due)],
);

export const unitProgress = sqliteTable(
  "unit_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    course: text("course").notNull(),
    unit: text("unit").notNull(),
    /** 0..3 */
    stars: integer("stars").notNull().default(0),
    runs: integer("runs").notNull().default(0),
    bestAccuracy: real("best_accuracy").notNull().default(0),
    completedAt: integer("completed_at"),
  },
  (t) => [uniqueIndex("unit_progress_uq").on(t.course, t.unit)],
);

/** Branches the user adds to a course (engine- or book-generated, or from their own games). */
export const customLines = sqliteTable("custom_lines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  course: text("course").notNull(),
  name: text("name").notNull(),
  moves: text("moves", { mode: "json" }).$type<string[]>().notNull(),
  source: text("source").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const games = sqliteTable(
  "games",
  {
    id: text("id").primaryKey(),
    /** chesscom | lichess | pgn | stockshushi */
    source: text("source").notNull(),
    url: text("url"),
    pgn: text("pgn").notNull(),
    white: text("white").notNull(),
    black: text("black").notNull(),
    whiteElo: integer("white_elo"),
    blackElo: integer("black_elo"),
    myColor: text("my_color").$type<"white" | "black">().notNull(),
    /** 1-0 | 0-1 | 1/2-1/2 | * */
    result: text("result").notNull(),
    /** bullet | blitz | rapid | daily | classical | casual */
    speed: text("speed"),
    eco: text("eco"),
    opening: text("opening"),
    playedAt: integer("played_at").notNull(),
    reviewedAt: integer("reviewed_at"),
    review: text("review", { mode: "json" }).$type<GameReview>(),
  },
  (t) => [index("games_played").on(t.playedAt)],
);

/** My own bad moves, drilled until they stick. */
export const mistakes = sqliteTable(
  "mistakes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gameId: text("game_id").notNull(),
    ply: integer("ply").notNull(),
    fen: text("fen").notNull(),
    playedUci: text("played_uci").notNull(),
    bestUci: text("best_uci").notNull(),
    /** Moves nearly as good as the best one; also accepted in the drill. */
    accept: text("accept", { mode: "json" }).$type<string[]>().notNull(),
    kind: text("kind").notNull(),
    phase: text("phase").$type<"opening" | "middlegame" | "endgame">().notNull(),
    winLoss: real("win_loss").notNull(),
    explanation: text("explanation"),
    ...srs,
  },
  (t) => [uniqueIndex("mistake_uq").on(t.gameId, t.ply), index("mistake_due").on(t.due)],
);

export const puzzleAttempts = sqliteTable(
  "puzzle_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    puzzleId: text("puzzle_id").notNull(),
    puzzleRating: integer("puzzle_rating").notNull(),
    themes: text("themes").notNull(),
    correct: integer("correct", { mode: "boolean" }).notNull(),
    usedHint: integer("used_hint", { mode: "boolean" }).notNull().default(false),
    ms: integer("ms").notNull(),
    ratingAfter: integer("rating_after").notNull(),
    at: integer("at").notNull(),
  },
  (t) => [index("attempt_at").on(t.at), index("attempt_puzzle").on(t.puzzleId)],
);

/** Puzzle streak runs. Saved after every solve, so a closed tab does not lose a run. */
export const streakRuns = sqliteTable("streak_runs", {
  id: text("id").primaryKey(),
  score: integer("score").notNull(),
  /** Rating of the hardest puzzle solved. */
  peak: integer("peak").notNull(),
  at: integer("at").notNull(),
});

/** 1 is the owner, whose tables have plain names; for the others see tenant.ts. Login tables are left out of backups on purpose. */
export const account = sqliteTable("account", { id: integer("id").primaryKey(), username: text("username").notNull(), /** scrypt, "salt.key" */ hash: text("hash").notNull() });
/** `id` is the SHA-256 of the cookie, so a leaked table does not let anyone in. */
export const sessions = sqliteTable("sessions", { id: text("id").primaryKey(), expires: integer("expires").notNull(), /** account.id */ user: integer("user").notNull().default(1) });
export const loginAttempts = sqliteTable("login_attempts", { who: text("who").primaryKey(), tries: integer("tries").notNull(), until: integer("until").notNull(), at: integer("at").notNull() });

/** Append-only log; streaks, daily goals, XP and the stats page are all computed from this. */
export const activity = sqliteTable(
  "activity",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Local calendar day, YYYY-MM-DD */
    day: text("day").notNull(),
    /** opening | puzzle | mistake | game | review | middlegame */
    kind: text("kind").notNull(),
    xp: integer("xp").notNull(),
    correct: integer("correct", { mode: "boolean" }),
    ref: text("ref"),
    at: integer("at").notNull(),
  },
  (t) => [index("activity_day").on(t.day)],
);
