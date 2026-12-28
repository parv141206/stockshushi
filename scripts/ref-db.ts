import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATA = process.env.STOCKSHUSHI_DATA ?? path.join(import.meta.dirname, "..", "data");
export const RAW = path.join(DATA, "raw");
mkdirSync(RAW, { recursive: true });

/** Same tables as src/server/db/ref-schema.ts. A fresh copy is filled next to the live one, then swapped in, so a running app never sees a half-built table. */
const TABLES = {
  puzzles: "(id text primary key not null, fen text not null, moves text not null, rating integer not null, popularity integer not null, themes text not null, opening_tags text)",
  puzzle_themes: "(theme text not null, rating integer not null, puzzle_id text not null, primary key (theme, rating, puzzle_id)) without rowid",
  book_moves: "(epd text not null, band integer not null, uci text not null, san text not null, white integer not null, draws integer not null, black integer not null, primary key (epd, band, uci)) without rowid",
  opening_names: "(epd text primary key not null, eco text not null, name text not null)",
};
export type Table = keyof typeof TABLES;

export function openRef() {
  const db = new DatabaseSync(path.join(DATA, "reference.db"));
  db.exec("pragma busy_timeout = 30000; pragma journal_mode = wal; pragma synchronous = normal; create table if not exists ref_meta (key text primary key, value integer not null)");
  return db;
}
export function createNew(db: DatabaseSync, ...tables: Table[]) {
  for (const t of tables) db.exec(`drop table if exists ${t}_new; create table ${t}_new ${TABLES[t]}`);
}
/** Swap the `_new` tables in and remember how much they hold, all in one transaction. */
export function publish(db: DatabaseSync, step: string, size: number, ...tables: Table[]) {
  db.exec("begin immediate");
  for (const t of tables) db.exec(`drop table if exists ${t}; alter table ${t}_new rename to ${t}`);
  if (tables.includes("puzzles")) db.exec("create index if not exists puzzles_rating on puzzles (rating)");
  db.prepare("insert or replace into ref_meta values (?, ?)").run(step, size);
  db.exec("commit; pragma wal_checkpoint(truncate)");
}
export function builtSize(step: string) {
  const db = openRef();
  const row = db.prepare("select value from ref_meta where key = ?").get(step) as { value: number } | undefined;
  db.close();
  return row?.value ?? 0;
}
export const n = (x: number) => Math.round(x).toLocaleString("en-US");
export const isMain = (url: string) => process.argv[1] === new URL(url).pathname;
