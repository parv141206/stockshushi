/**
 * Opening book from real games: streams the start of a Lichess monthly dump (CC0) and stops after enough games. Nothing but the result is saved.
 * Usage: tsx scripts/build-book.ts [games=1200000] [month=2026-11]
 *
 * chess.js is too slow for every move of every game, so games are first counted as plain move-text tries,
 * and only lines that were played at least twice are replayed to find their positions.
 */
import { Chess } from "chess.js";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { once } from "node:events";
import type { Writable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { createNew, isMain, n, openRef, publish, RAW } from "./ref-db";

const BANDS = [1000, 1200, 1400, 1600, 1800, 2000];
const PLIES = 24;
const MIN_GAMES = 5;
/** A connection this quiet is dead. */
const STALL_MS = 30_000;
export const FULL_GAMES = 1_200_000;
export const QUICK_GAMES = 100_000;

const bandOf = (elo: number) => (elo < 1000 ? 0 : Math.min(2000, Math.floor(elo / 200) * 200));
/** FEN without move counters, the same key as `epd()` in src/lib/chess/score.ts. */
const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

/** Feeds the dump into `out` until aborted, picking up where it left off when the connection drops. */
async function feed(url: string, out: Writable, signal: AbortSignal) {
  let at = 0;
  for (let failures = 0; !signal.aborted; ) {
    const stalled = new AbortController();
    let timer = setTimeout(() => stalled.abort(), STALL_MS);
    try {
      const res = await fetch(url, { signal: AbortSignal.any([signal, stalled.signal]), headers: at ? { Range: `bytes=${at}-` } : {} });
      if (res.status !== (at ? 206 : 200)) throw new Error(`Game download failed: ${res.status}`);
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        at += chunk.length;
        failures = 0;
        clearTimeout(timer);
        if (!out.write(chunk)) await once(out, "drain", { signal });
        timer = setTimeout(() => stalled.abort(), STALL_MS);
      }
      break;
    } catch (e) {
      if (signal.aborted) return;
      if (++failures > 8) { out.end(); throw e; }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** failures));
    } finally {
      clearTimeout(timer);
    }
  }
  out.end();
}

/** Move-text trie in flat arrays: node = (parent, san) with win/draw/loss counts. Ids 0..5 are the six band roots. */
class Trie {
  size = BANDS.length;
  sans: string[] = [];
  private ids = new Map<string, number>();
  parent: Uint32Array; san: Uint16Array; w: Uint32Array; d: Uint32Array; b: Uint32Array;
  private table: Uint32Array; private mask: number;
  constructor(games: number) {
    // About 14 new nodes per game early on, falling as lines repeat.
    const cap = Math.min(34_000_000, games * 20 + 1000);
    const slots = 2 ** Math.ceil(Math.log2(cap * 1.4));
    this.parent = new Uint32Array(cap); this.san = new Uint16Array(cap);
    this.w = new Uint32Array(cap); this.d = new Uint32Array(cap); this.b = new Uint32Array(cap);
    this.table = new Uint32Array(slots); this.mask = slots - 1;
  }
  add(root: number, moves: string[], result: "w" | "d" | "b") {
    let node = root;
    for (const m of moves) {
      let s = this.ids.get(m);
      if (s === undefined) { s = this.sans.length; this.sans.push(m); this.ids.set(m, s); }
      let h = Math.imul(node + 1, 0x9e3779b1) ^ Math.imul(s + 1, 0x85ebca6b);
      h ^= h >>> 15;
      let i = h & this.mask, next = 0;
      while ((next = this.table[i]!) && (this.parent[next] !== node || this.san[next] !== s)) i = (i + 1) & this.mask;
      if (!next) {
        if (this.size >= this.parent.length) return;
        next = this.size++;
        this.table[i] = next;
        this.parent[next] = node;
        this.san[next] = s;
      }
      this[result][next]!++;
      node = next;
    }
  }
  /** Child lists for lines played at least twice; frees the lookup table. */
  survivors() {
    this.table = new Uint32Array(0);
    const first = new Uint32Array(this.size), sibling = new Uint32Array(this.size);
    let kept = 0;
    for (let i = BANDS.length; i < this.size; i++) {
      if (this.w[i]! + this.d[i]! + this.b[i]! < 2) continue;
      sibling[i] = first[this.parent[i]!]!;
      first[this.parent[i]!] = i;
      kept++;
    }
    return { first, sibling, kept };
  }
}

const TOKEN = /(?:\d+\.+ )?([^\s{]+) ?(?:\{[^}]*\} ?)*/y;
function openingMoves(line: string) {
  const out: string[] = [];
  TOKEN.lastIndex = 0;
  while (out.length < PLIES) {
    const m = TOKEN.exec(line);
    if (!m || !/^[a-hKQRBNO]/.test(m[1]!)) break;
    out.push(m[1]!.replace(/[?!]+$/, ""));
  }
  return out;
}

async function countGames(url: string, target: number) {
  const trie = new Trie(target);
  const zstd = spawn("zstd", ["-dcq"], { stdio: ["pipe", "pipe", "ignore"] });
  const failed = once(zstd, "error").then(([e]) => { throw new Error(`Could not start zstd. Install it first. (${e})`); });
  failed.catch(() => undefined);
  zstd.stdin.on("error", () => undefined); // closing early is how we stop
  await Promise.race([once(zstd, "spawn"), failed]);
  const stop = new AbortController();
  const feeding = feed(url, zstd.stdin, stop.signal);
  feeding.catch(() => undefined);
  let seen = 0, kept = 0, tags: Record<string, string> = {};
  const perBand = BANDS.map(() => 0);
  for await (const line of createInterface({ input: zstd.stdout, crlfDelay: Infinity })) {
    if (line[0] === "[") {
      const q = line.indexOf('"');
      tags[line.slice(1, q - 1)] = line.slice(q + 1, -2);
      continue;
    }
    if (!line) continue;
    const t = tags;
    tags = {};
    if (++seen % 20_000 === 0) process.stdout.write(`\r  read ${n(seen)} games, kept ${n(kept)} of ${n(target)}`);
    const band = bandOf(Number(t.WhiteElo));
    const [base, inc] = (t.TimeControl ?? "").split("+").map(Number);
    if (!band || band !== bandOf(Number(t.BlackElo)) || !(base! + 40 * inc! >= 180) || t.WhiteTitle === "BOT" || t.BlackTitle === "BOT") continue;
    const result = t.Result === "1-0" ? "w" : t.Result === "0-1" ? "b" : t.Result === "1/2-1/2" ? "d" : null;
    const moves = openingMoves(line);
    if (!result || moves.length < 6) continue;
    const root = BANDS.indexOf(band);
    trie.add(root, moves, result);
    perBand[root]!++;
    if (++kept >= target) break;
  }
  stop.abort();
  zstd.kill();
  if (kept < target) await feeding; // surfaces the real download error
  if (!kept) throw new Error("No games could be read from the download.");
  process.stdout.write(`\r  read ${n(seen)} games, kept ${n(kept)}: ${BANDS.map((b, i) => `${b}: ${n(perBand[i]!)}`).join(", ")}\n`);
  return { trie, kept };
}

export async function buildBook(games = FULL_GAMES, month = "2026-11") {
  const { trie, kept } = await countGames(`https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`, games);
  const { first, sibling, kept: lines } = trie.survivors();
  console.log(`  ${n(trie.size)} different lines, ${n(lines)} played more than once. Replaying those.`);

  // Different move orders reach the same position; the scratch file adds them up on disk instead of in memory.
  const workFile = path.join(RAW, "book-work.db");
  rmSync(workFile, { force: true });
  const work = new DatabaseSync(workFile);
  work.exec("pragma journal_mode = off; pragma synchronous = off; pragma cache_size = -200000; create table m (epd text, band integer, uci text, san text, w integer, d integer, b integer, primary key (epd, band, uci)) without rowid; begin");
  const add = work.prepare("insert into m values (?, ?, ?, ?, ?, ?, ?) on conflict do update set w = w + excluded.w, d = d + excluded.d, b = b + excluded.b");
  const chess = new Chess();
  let done = 0, bad = 0;
  /** `nodes` is the same line in each band (0 = not played there). */
  const walk = (nodes: number[], depth: number) => {
    const bySan = new Map<number, number[]>();
    nodes.forEach((node, i) => {
      if (!node && depth) return;
      for (let c = first[node]!; c; c = sibling[c]!) {
        const s = trie.san[c]!;
        let row = bySan.get(s);
        if (!row) bySan.set(s, (row = BANDS.map(() => 0)));
        row[i] = c;
      }
    });
    if (!bySan.size) return;
    const here = epd(chess.fen());
    for (const [s, row] of bySan) {
      let m;
      try { m = chess.move(trie.sans[s]!); } catch { bad++; continue; }
      row.forEach((c, i) => {
        if (!c) return;
        add.run(here, BANDS[i]!, m.lan, m.san, trie.w[c]!, trie.d[c]!, trie.b[c]!);
        if (++done % 50_000 === 0) process.stdout.write(`\r  replayed ${n(done)} of ${n(lines)}`);
      });
      walk(row, depth + 1);
      chess.undo();
    }
  };
  walk(BANDS.map((_, i) => i), 0);
  work.exec("commit");
  work.close();

  const db = openRef();
  createNew(db, "book_moves");
  db.prepare("attach ? as work").run(workFile);
  db.exec(`insert into book_moves_new select epd, band, uci, san, w, d, b from work.m where w + d + b >= ${MIN_GAMES} order by epd, band, uci; detach work`);
  publish(db, "book", kept, "book_moves");
  const rows = (db.prepare("select count(*) c from book_moves").get() as { c: number }).c;
  db.close();
  rmSync(workFile, { force: true });
  process.stdout.write(`\r  book has ${n(rows)} moves from ${n(kept)} games${bad ? ` (${bad} unreadable lines skipped)` : ""}\n`);
}

/** Names from github.com/lichess-org/chess-openings (CC0). */
export async function importNames() {
  const db = openRef();
  const chess = new Chess();
  createNew(db, "opening_names");
  const add = db.prepare("insert or replace into opening_names_new values (?, ?, ?)");
  let count = 0;
  for (const f of "abcde") {
    const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`);
    if (!res.ok) throw new Error(`Opening names download failed: ${res.status}`);
    const rows = (await res.text()).trim().split("\n").slice(1);
    db.exec("begin");
    for (const row of rows) {
      const [eco, name, pgn] = row.split("\t") as [string, string, string];
      chess.reset();
      for (const m of pgn.replace(/\d+\.+\s*/g, "").trim().split(/\s+/)) chess.move(m);
      add.run(epd(chess.fen()), eco, name);
      count++;
    }
    db.exec("commit");
  }
  publish(db, "names", count, "opening_names");
  db.close();
  console.log(`  ${n(count)} opening names`);
}

if (isMain(import.meta.url)) await buildBook(Number(process.argv[2] ?? FULL_GAMES), process.argv[3]);
