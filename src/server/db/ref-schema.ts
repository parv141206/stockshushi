import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Reference data: data/reference.db. Built by scripts from CC0 Lichess exports; safe to delete and rebuild. */

export const puzzles = sqliteTable(
  "puzzles",
  {
    id: text("id").primaryKey(),
    /** Position BEFORE the opponent's setup move, as Lichess publishes it. */
    fen: text("fen").notNull(),
    /** Space-separated UCI. moves[0] is the opponent's setup move; the solver plays moves[1], [3], ... */
    moves: text("moves").notNull(),
    rating: integer("rating").notNull(),
    popularity: integer("popularity").notNull(),
    /** Space-separated Lichess theme keys. */
    themes: text("themes").notNull(),
    openingTags: text("opening_tags"),
  },
  (t) => [index("puzzles_rating").on(t.rating)],
);

export const puzzleThemes = sqliteTable(
  "puzzle_themes",
  { theme: text("theme").notNull(), rating: integer("rating").notNull(), puzzleId: text("puzzle_id").notNull() },
  (t) => [primaryKey({ columns: [t.theme, t.rating, t.puzzleId] })],
);

/** What real players do. band = lower edge of the average-rating group (Lichess scale). */
export const bookMoves = sqliteTable(
  "book_moves",
  {
    epd: text("epd").notNull(),
    band: integer("band").notNull(),
    uci: text("uci").notNull(),
    san: text("san").notNull(),
    white: integer("white").notNull(),
    draws: integer("draws").notNull(),
    black: integer("black").notNull(),
  },
  (t) => [primaryKey({ columns: [t.epd, t.band, t.uci] })],
);

export const openingNames = sqliteTable("opening_names", {
  epd: text("epd").primaryKey(),
  eco: text("eco").notNull(),
  name: text("name").notNull(),
});
