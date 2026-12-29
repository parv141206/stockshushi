# StockShushi: how it fits together

A personal, open source (AGPL-3.0) chess trainer. One user, one laptop, no accounts. The owner is about 1300 on
chess.com and coming back after two years. Learning loop: learn an opening from either side -> drill it with spaced
repetition -> play -> import and review the game -> your mistakes become drills.

## Principles
- **Live logic, not canned answers.** Course files say what to teach. The book (real games at the user's rating) decides
  what opponents play. Stockfish judges every off-course move on the spot. Maia plays like a human afterwards.
- **Never make up chess.** Every explanation comes from a checked board fact or an engine line.
- **Repetition is the point.** One click starts the next rep. Boards react instantly. Keyboard: Space/Enter = next.
- Wrong move: say why it is bad in one line, let the user retry, bring the position back in the same session.

## Stack
Next 16 (App Router), tRPC (`src/server/api`), Drizzle + libsql files in `data/`, Tailwind 4, chessground, chess.js, ts-fsrs, motion.
`data/stockshushi.db` = the user's progress, never delete or rewrite it. `data/reference.db` = puzzles and book, rebuildable.
Contracts: `src/lib/chess/types.ts`, `src/lib/engine/index.ts`, `src/server/db/schema.ts`, `src/lib/srs.ts`, `src/server/activity.ts`.

## Shared API contracts between areas
- `src/server/book.ts`: `bookMoves(fen, band): Promise<{ total, moves: { uci, san, white, draws, black, total, share }[] }>` sorted by share (0..1);
  `openingName(fen): Promise<{ eco, name } | null>`; both also at `api.book.moves({ fen, band? })` / `api.book.name({ fen })`. band defaults to `lichessBand(settings.elo)`.
- URLs: `/openings`, `/openings/[slug]`, `/openings/[slug]/[unit]` (trainer), `/review` (due opening cards), `/puzzles?theme=<key>`, `/puzzles/streak`, `/explorer?moves=<uci,uci>`,
  `/play?fen=<fen>&color=white|black&label=<text>`, `/games/[id]?ply=<n>`, `/mistakes`.
- Any finished exercise calls `logActivity` on the server, then the client invalidates `utils.progress.summary`.
- XP guide: opening card 2, finished unit 15, puzzle 5 (miss 1, in a streak 3), mistake fixed 4, game played 15, game reviewed 10.

## UI rules
- Feels like: calm Apple-like spacing, cozy colour, Duolingo-like friendliness (Shushi reacts, chunky buttons, stars, small celebrations). Not childish, not cluttered.
- Laptop first: must look right at 1440x900 and 1280x720, with board and controls visible WITHOUT page scrolling on board pages. Phones are out of scope.
- Only theme tokens (`bg-raised`, `text-ink2`, `border-line`, `bg-accent`...). No raw colours except the fixed mascot and move-class badge colours. Works in light and dark, in all themes.
- Use `src/components/ui`, `Board`, `EvalBar`, `Shushi`/`ShushiSays`, and `ContextSidebar` for the second-level sidebar.
- Text: sentence case, no em dashes, short friendly sentences, plain words. No all-caps labels. Icons from lucide. No emoji.
- Every data view has a loading, an empty and an error state. The user starts with zero games and zero history.
- Keep code small. No speculative options, no wrappers used once.

## Working in parallel
Several agents edit this tree at once. Edit only the files you own. If you need a change elsewhere, say so in your report; do not make it.
Do not commit, do not add packages, do not run `next build`, and do not start or stop the dev server (already on http://localhost:3456).
Never delete or reset `data/stockshushi.db`; for write tests use `STOCKSHUSHI_DATA=<temp dir>`. Remove rows you create in the real one.
RAM is limited: one headless Chrome at a time per agent, always closed. Keep each command under about a minute, or run it in the background.
Check: `pnpm tsc --noEmit` (ignore errors in files you do not own), `pnpm vitest run <file>`, `node scripts/shot.mjs /route shots/<area>-x.png 1440 900` and LOOK at the picture.
Do interactive checks with playwright-core (`channel: "chrome"`): really play moves by clicking squares and confirm what happens.

## Online

- `src/server/db/index.ts` uses Turso when `TURSO_DATABASE_URL` is set, else the local file. `reference.db` is always a file, shipped with the server.
- `scripts/vercel-build.ts` fetches engines and `reference.db`, migrates, then builds. Servers online never migrate by themselves.
- `src/server/auth.ts`: accounts made by script only, scrypt, hashed session tokens, locks per address. Every tRPC call goes through `procedure`, which needs a session and runs the call in `asUser()`. Account 1 owns the plain tables, others get `u2_games` and so on (`src/server/db/tenant.ts`).
- Dates: use `src/server/day.ts`, never the server's own clock zone.
