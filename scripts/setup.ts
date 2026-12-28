/**
 * Everything the app needs, in one go: `pnpm run setup`. Finished steps are skipped, so it is safe to run again.
 * --quick  small opening book (a few minutes instead of an hour or so)
 */
import { buildBook, FULL_GAMES, importNames, QUICK_GAMES } from "./build-book";
import { importPuzzles } from "./import-puzzles";
import { builtSize } from "./ref-db";
import { fetchReference } from "./fetch-reference";
import { setupEngine } from "./setup-engine";

/** The finished file from the releases page fills all three tables at once. --build makes them from the raw exports instead. */
if (!process.argv.includes("--build") && !process.argv.includes("--quick")) await fetchReference().catch((e: Error) => console.log(`${e.message}. Building it here instead.`));

const games = process.argv.includes("--quick") ? QUICK_GAMES : FULL_GAMES;
const steps: { title: string; done: () => boolean; run: () => unknown }[] = [
  { title: "Chess engines", done: () => false, run: setupEngine },
  { title: "Opening names", done: () => builtSize("names") > 0, run: importNames },
  { title: "Puzzles (311 MB download)", done: () => builtSize("puzzles") > 0, run: importPuzzles },
  { title: `Opening book from ${games.toLocaleString("en-US")} real games`, done: () => builtSize("book") >= games, run: () => buildBook(games) },
];

for (const [i, s] of steps.entries()) {
  console.log(`\n[${i + 1}/${steps.length}] ${s.title}`);
  if (s.done()) { console.log("  already here"); continue; }
  const t = Date.now();
  try {
    await s.run();
  } catch (e) {
    console.error(`\n  This step failed: ${(e as Error).message}\n  Run "pnpm run setup" again to carry on from here.`);
    process.exit(1);
  }
  console.log(`  done in ${Math.round((Date.now() - t) / 1000)} s`);
}
console.log("\nAll set. Start the app with: pnpm dev");
