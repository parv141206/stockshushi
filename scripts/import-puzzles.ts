/** Lichess puzzles (CC0) -> data/reference.db. Usage: tsx scripts/import-puzzles.ts */
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createNew, isMain, n, openRef, publish, RAW } from "./ref-db";

const URL_ = "https://database.lichess.org/lichess_db_puzzle.csv.zst";
const FILE = path.join(RAW, "puzzles.csv.zst");
const LOW = 600, HIGH = 2600, STEP = 100, PER_STEP = 20_000;
/** Say how long the line is or where the game came from, not what to look for. */
const SKIP = new Set(["short", "long", "veryLong", "oneMove", "master", "masterVsMaster", "superGM", "mate", "crushing", "advantage", "equality"]);
/** Common labels add nothing to a puzzle's teaching value. */
const PLAIN = new Set(["middlegame", "endgame", "opening"]);

interface Row { id: string; fen: string; moves: string; rating: number; popularity: number; themes: string; tags: string; score: number }

export async function downloadPuzzles() {
  if (existsSync(FILE)) return;
  const res = await fetch(URL_);
  if (!res.ok || !res.body) throw new Error(`Puzzle download failed: ${res.status}`);
  const total = Number(res.headers.get("content-length"));
  const part = `${FILE}.part`;
  const timer = setInterval(() => existsSync(part) && process.stdout.write(`\r  downloading ${n(statSync(part).size / 1e6)} of ${n(total / 1e6)} MB`), 1000);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part)).finally(() => clearInterval(timer));
  process.stdout.write("\n");
  renameSync(part, FILE);
}

export async function importPuzzles() {
  await downloadPuzzles();
  const buckets: Row[][] = Array.from({ length: (HIGH - LOW) / STEP }, () => []);
  const trim = (b: Row[]) => { b.sort((x, y) => y.score - x.score); b.length = Math.min(b.length, PER_STEP); };
  const zstd = spawn("zstd", ["-dcq", FILE], { stdio: ["ignore", "pipe", "inherit"] });
  const done = new Promise<void>((ok, bad) => zstd.on("error", bad).on("close", (c) => (c ? bad(new Error(`zstd stopped with code ${c}`)) : ok())));
  let read = 0;
  for await (const line of createInterface({ input: zstd.stdout, crlfDelay: Infinity })) {
    if (++read % 500_000 === 0) process.stdout.write(`\r  read ${n(read)} puzzles`);
    const [id, fen, moves, r, dev, pop, plays, themes, , tags] = line.split(",");
    const rating = Number(r), popularity = Number(pop), nb = Number(plays);
    if (!(rating >= LOW && rating < HIGH) || popularity < 85 || nb < 500 || Number(dev) > 90) continue;
    const useful = themes!.split(" ").filter((t) => !SKIP.has(t) && !PLAIN.has(t)).length;
    const score = popularity + Math.min(14, Math.log2(nb)) + 2 * Math.min(4, useful) + (tags ? 3 : 0);
    const b = buckets[Math.floor((rating - LOW) / STEP)]!;
    // Copy the strings out of the line, or every kept field would keep its whole input chunk in memory.
    b.push(JSON.parse(JSON.stringify({ id, fen, moves, rating, popularity, themes, tags, score })) as Row);
    if (b.length >= PER_STEP * 2) trim(b);
  }
  await done;

  const db = openRef();
  createNew(db, "puzzles", "puzzle_themes");
  const addPuzzle = db.prepare("insert or ignore into puzzles_new values (?, ?, ?, ?, ?, ?, ?)");
  const addTheme = db.prepare("insert or ignore into puzzle_themes_new values (?, ?, ?)");
  let kept = 0;
  for (const b of buckets) {
    trim(b);
    db.exec("begin");
    for (const p of b) {
      addPuzzle.run(p.id, p.fen, p.moves, p.rating, p.popularity, p.themes, p.tags || null);
      for (const t of p.themes.split(" ")) if (!SKIP.has(t)) addTheme.run(t, p.rating, p.id);
      // The opening family doubles as a theme: "opening:Caro-Kann_Defense".
      if (p.tags) addTheme.run(`opening:${p.tags.split(" ")[0]}`, p.rating, p.id);
      kept++;
    }
    db.exec("commit");
  }
  publish(db, "puzzles", kept, "puzzles", "puzzle_themes");
  db.close();
  process.stdout.write(`\r  kept ${n(kept)} of ${n(read)} puzzles\n`);
}

if (isMain(import.meta.url)) await importPuzzles();
