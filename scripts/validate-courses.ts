/**
 * Checks the opening courses: pnpm tsx scripts/validate-courses.ts [slug...] [--show] [--fast]
 * --show prints every line with evals and the engine's choice; --fast skips the engine.
 * Evals are cached in data/raw/course-evals.json. Mark a deliberate gambit by using the word "gambit" in the
 * note of that move (allows the eval loss) or anywhere in the line's notes (allows a worse final position).
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import { Chess } from "chess.js";
import type { Course } from "../src/lib/chess/types";

const ROOT = resolve(import.meta.dirname, "..");
const DIR = resolve(ROOT, "src/content/openings");
const CACHE = resolve(ROOT, "data/raw/course-evals.json");
const DEPTH = 16;
const WORKERS = 4;
const SLUGS = [
  "london", "italian", "ruy-lopez", "english", "vs-caro-kann", "vs-sicilian", "vs-kings-indian",
  "caro-kann", "kings-indian", "vs-london", "vs-ruy-lopez", "vs-english", "vs-italian", "french",
];

/** Score for the side to move in centipawns (mates become +-10000), plus the best line in UCI. */
type Eval = { cp: number; pv: string[] };
const args = process.argv.slice(2);
const show = args.includes("--show");
const fast = args.includes("--fast");
const wanted = args.filter((a) => !a.startsWith("--"));
const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

const readCache = (): Record<string, Eval> => (existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {});
const cache = readCache();
/** Two authors may run this at once, so merge with what is on disk and swap the file in one step. */
function saveCache() {
  Object.assign(cache, { ...readCache(), ...cache });
  writeFileSync(`${CACHE}.${process.pid}`, JSON.stringify(cache));
  renameSync(`${CACHE}.${process.pid}`, CACHE);
}

const enginePath = resolve(
  createRequire(import.meta.url).resolve("stockfish/package.json"), "../bin/stockfish-19-lite-single.js",
);
async function evalAll(fens: string[]) {
  const queue = fens.filter((f) => !cache[epd(f)]);
  if (!queue.length) return;
  console.log(`Engine: ${queue.length} new positions at depth ${DEPTH}...`);
  const worker = async () => {
    const p = spawn(process.execPath, [enginePath], { stdio: ["pipe", "pipe", "ignore"] });
    p.on("error", (e) => { throw e; });
    let buf = "";
    let onLine = (_: string) => {};
    p.stdout.on("data", (d) => {
      buf += d;
      const lines = buf.split("\n");
      buf = lines.pop()!;
      lines.forEach((l) => onLine(l));
    });
    p.stdin.write("setoption name Hash value 32\n");
    for (let fen = queue.shift(); fen; fen = queue.shift()) {
      const g = new Chess(fen);
      if (g.isGameOver()) {
        cache[epd(fen)] = { cp: g.isCheckmate() ? -10000 : 0, pv: [] };
        continue;
      }
      cache[epd(fen)] = await new Promise<Eval>((done) => {
        let last: Eval = { cp: 0, pv: [] };
        
        onLine = (l) => {
          const m = l.match(/ score (cp|mate) (-?\d+).* pv (.+)/);
          if (m && !/ (lower|upper)bound /.test(l)) {
            const n = Number(m[2]);
            last = { cp: m[1] === "cp" ? n : Math.sign(n) * (10000 - Math.abs(n)), pv: m[3]!.trim().split(" ").slice(0, 8) };
          }
          if (l.startsWith("bestmove")) done(last);
        };
        p.stdin.write(`ucinewgame\nposition fen ${fen}\ngo depth ${DEPTH}\n`);
      });
    }
    p.kill();
  };
  await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, worker));
  saveCache();
}

const pvSan = (fen: string, pv: string[], n = 5) => {
  const g = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, n)) {
    try {
      out.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return out.join(" ");
};
const pawns = (cp: number) => (Math.abs(cp) > 9000 ? (cp > 0 ? "#" : "-#") : (cp / 100).toFixed(1));

async function loadCourse(slug: string): Promise<Course> {
  const mod = await import(pathToFileURL(resolve(DIR, `${slug}.ts`)).href);
  return mod.course ?? mod.default?.course;
}

const refPath = resolve(ROOT, "data/reference.db");
const ref = existsSync(refPath) && statSync(refPath).size > 0 ? createClient({ url: `file:${refPath}` }) : null;
const hasBook = ref
  ? (await ref.execute("select 1 from sqlite_master where name = 'book_moves'")).rows.length > 0
  : false;

let totalErrors = 0;
for (const slug of wanted.length ? wanted : SLUGS) {
  if (!existsSync(resolve(DIR, `${slug}.ts`))) {
    console.log(`\n${slug}: not written yet`);
    continue;
  }
  const course = await loadCourse(slug);
  const errors: string[] = [];
  const warns: string[] = [];
  const mine = course.side === "white" ? "w" : "b";
  const lines = course.units.flatMap((u) => u.lines.map((l) => ({ ...l, unit: u.id })));

  if (course.slug !== slug) errors.push(`slug is "${course.slug}", file is "${slug}"`);
  if (course.mirror && !SLUGS.includes(course.mirror)) errors.push(`unknown mirror "${course.mirror}"`);
  const dup = (ids: string[], what: string) =>
    ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => errors.push(`duplicate ${what} id "${id}"`));
  dup(course.units.map((u) => u.id), "unit");
  dup(lines.map((l) => l.id), "line");
  dup(lines.map((l) => l.moves), "moves in line");
  if (!lines.some((l) => l.id === course.tabiya)) errors.push(`tabiya "${course.tabiya}" is not a line id`);
  if (/—|–/.test(JSON.stringify(course))) errors.push("contains an em or en dash");

  // epd -> the course's move for the user / the opponent replies it answers
  const answer = new Map<string, { san: string; line: string }>();
  const replies = new Map<string, { fen: string; path: string; ply: number; sans: Set<string> }>();
  const parsed: { line: (typeof lines)[number]; fens: string[]; sans: string[] }[] = [];
  for (const line of lines) {
    const g = new Chess();
    const fens = [g.fen()];
    const sans: string[] = [];
    for (const raw of line.moves.trim().split(/\s+/)) {
      const key = epd(g.fen());
      const turn = g.turn();
      let san: string;
      try {
        san = g.move(raw).san;
      } catch {
        errors.push(`${line.id}: illegal move ${raw} at ply ${sans.length + 1} after "${sans.join(" ")}"`);
        break;
      }
      if (san !== raw) warns.push(`${line.id}: write ${san} instead of ${raw}`);
      if (turn === mine) {
        const prev = answer.get(key);
        if (prev && prev.san !== san)
          errors.push(`${line.id}: plays ${san} after "${sans.join(" ")}", but ${prev.line} plays ${prev.san}`);
        if (!prev) answer.set(key, { san, line: line.id });
      } else {
        const r = replies.get(key) ?? { fen: fens.at(-1)!, path: sans.join(" "), ply: sans.length, sans: new Set<string>() };
        r.sans.add(san);
        replies.set(key, r);
      }
      sans.push(san);
      fens.push(g.fen());
    }
    for (const k of Object.keys(line.notes))
      if (Number(k) < 1 || Number(k) > sans.length) errors.push(`${line.id}: note on ply ${k}, line has ${sans.length}`);
    const myPlies = sans.map((_, i) => i + 1).filter((p) => (p % 2 === 1) === (mine === "w"));
    const bare = myPlies.filter((p) => !line.notes[p]);
    if (bare.length > myPlies.length * 0.35) warns.push(`${line.id}: ${bare.length} of ${myPlies.length} user moves have no note`);
    if (myPlies.at(-1) !== sans.length) warns.push(`${line.id}: ends on an opponent move`);
    parsed.push({ line, fens, sans });
  }

  if (!fast) {
    await evalAll([...new Map(parsed.flatMap((p) => p.fens).map((f) => [epd(f), f])).values()]);
    const seen = new Set<string>();
    for (const { line, fens, sans } of parsed) {
      if (show) console.log(`\n[${line.unit}] ${line.id}`);
      sans.forEach((san, i) => {
        const before = cache[epd(fens[i]!)]!;
        const after = cache[epd(fens[i + 1]!)]!;
        const isMine = new Chess(fens[i]!).turn() === mine;
        const loss = before.cp + after.cp;
        const best = pvSan(fens[i]!, before.pv);
        const evalMine = isMine ? -after.cp : after.cp;
        if (show)
          console.log(`  ${String(i + 1).padStart(2)} ${isMine ? " " : "."}${san.padEnd(8)} ${pawns(evalMine).padStart(5)}  ${loss > 40 ? `-${pawns(loss)}` : ""}\t${best}`);
        const id = `${epd(fens[i]!)} ${san}`;
        // Playing the engine's own choice is never a mistake, whatever the next search says.
        if (!isMine || seen.has(id) || best.split(" ")[0] === san) return;
        seen.add(id);
        const winning = -after.cp > 400;
        if (loss > 60 && !/gambit/i.test(line.notes[i + 1] ?? "")) {
          const text = `${line.id}: ply ${i + 1} ${san} loses ${pawns(loss)} (${pawns(before.cp)} to ${pawns(-after.cp)}), best ${best}`;
          (loss > 120 && !winning ? errors : warns).push(text);
        }
      });
      const end = cache[epd(fens.at(-1)!)]!;
      const final = new Chess(fens.at(-1)!).turn() === mine ? end.cp : -end.cp;
      if (final < -80 && !/gambit/i.test(Object.values(line.notes).join(" ")))
        errors.push(`${line.id}: ends at ${pawns(final)} for the user`);
    }
  }

  console.log(`\n${slug}: ${course.units.length} units, ${lines.length} lines, ${answer.size} positions to learn`);
  errors.forEach((e) => console.log(`  ERROR ${e}`));
  warns.forEach((w) => console.log(`  warn  ${w}`));
  if (hasBook) await coverage(course, replies);
  totalErrors += errors.length;
}
console.log(totalErrors ? `\n${totalErrors} errors` : "\nNo errors");
process.exit(totalErrors ? 1 : 0);

/** Popular replies (over 8 percent at 1400 or 1600) in the first 8 moves that no line answers, most often met first. */
async function coverage(course: Course, replies: Map<string, { fen: string; path: string; ply: number; sans: Set<string> }>) {
  const table = async (key: string) => {
    const { rows } = await ref!.execute({
      sql: "select band, san, white + draws + black n from book_moves where epd = ? and band in (1400, 1600)", args: [key],
    });
    const total = new Map<number, number>();
    for (const r of rows) total.set(Number(r.band), (total.get(Number(r.band)) ?? 0) + Number(r.n));
    const share = new Map<string, number>();
    for (const r of rows)
      if (total.get(Number(r.band))! >= 40)
        share.set(String(r.san), Math.max(share.get(String(r.san)) ?? 0, Number(r.n) / total.get(Number(r.band))!));
    return share;
  };
  // a reply that lands in a position another line reaches (a transposition) is covered
  const known = new Set<string>();
  for (const line of course.units.flatMap((u) => u.lines)) {
    const g = new Chess();
    for (const san of line.moves.split(" ")) known.add(epd(g.fen())), g.move(san);
  }
  const gaps: { reach: number; text: string }[] = [];
  for (const [key, r] of replies) {
    if (r.ply >= 16) continue;
    let reach = 1;
    const g = new Chess();
    for (const san of r.path.split(" ").filter(Boolean)) {
      if ((g.turn() === "w") !== (course.side === "white")) reach *= (await table(epd(g.fen()))).get(san) ?? 0.02;
      g.move(san);
    }
    for (const [san, share] of await table(key)) {
      if (share <= 0.08 || r.sans.has(san)) continue;
      const after = new Chess(g.fen());
      after.move(san);
      if (!known.has(epd(after.fen())))
        gaps.push({ reach: reach * share, text: `after ${r.path || "the start"}: ${san} (${Math.round(share * 100)}% here)` });
    }
  }
  gaps.sort((a, b) => b.reach - a.reach);
  console.log(`  book: ${gaps.length} popular replies without a line${gaps.length ? " (games in 1000 that get there)" : ""}`);
  for (const g of gaps.slice(0, show ? 60 : 12)) console.log(`    ${(g.reach * 1000).toFixed(1).padStart(5)}  ${g.text}`);
}
