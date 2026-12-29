# StockShushi

A cozy chess trainer that runs on your own computer. It teaches you openings from both sides, drills them until they stick, plays you like a human would, and turns your own mistakes into exercises.

![Today](docs/screenshots/today.png)

## What it does

- **Openings.** Courses laid out as a path. You learn a line, then spaced repetition brings each position back just before you forget it.
- **Puzzles.** Taken from the Lichess database and matched to your rating. Set the starting point yourself or let ten puzzles find it. Streak mode gets harder until you miss.
- **Middlegames.** The plans that follow from your openings, plus short lessons on the ideas that decide club games.
- **Play.** Games against Shushi, who moves like people of a given rating (the Maia network picks the moves). An optional coach speaks up when you blunder and draws the reason on the board. An eval bar can be switched on.
- **Games.** Import from chess.com, Lichess or a PGN file, and export in chess.com's PGN format. Every move gets a label, a better option and a reason.
- **Line map.** Opens from a reviewed game or the explorer. The lines from a position become a tree of boards that you can grow with engine replies, likely human moves or your own.
- **Drawing.** Right-drag for an arrow, right-click for a square, with Shift, Ctrl or Alt for other colours. A left click clears it.
- **My mistakes.** Bad moves from your games come back as drills.

## Setup

You need Node 22 or newer, [pnpm](https://pnpm.io) and a recent Chrome (the only browser this is tested in).

```sh
pnpm install
pnpm run setup   # downloads engines, puzzles and the opening book, only needed once
pnpm dev
```

Then open http://localhost:3456. Setup downloads about 90 MB. `pnpm run setup --build` makes the puzzle and book files from the raw Lichess exports instead, which can take an hour.

## Put it online

On your own computer there is no login. Online there always is one, for accounts that only you can create. Each account has its own progress.

1. Import the repo in Vercel and connect a [Turso](https://vercel.com/marketplace/tursocloud) database to the project. It provides `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. Set `APP_TZ` to your timezone, for example `Asia/Kolkata`, so a day ends when yours does.
3. Deploy. The build fetches the engines and puzzles and creates the tables.
4. Create your account: `vercel env pull .env.cloud.local --environment production`, then `pnpm account --cloud`. Run it again to change the password. Add `--add` to make one for a friend.

## How it works

Stockfish and Maia both run in your browser. Stockfish judges moves on the spot, so you can leave the prepared lines and still get an answer. Explanations come from facts checked on the board or from the engine's own line.

Nothing leaves your machine, except when you ask for your public games from chess.com or Lichess. Your progress is one SQLite file, `data/stockshushi.db`. You can save and load it as JSON under Settings.

It is built with Next.js, tRPC, Drizzle and SQLite. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together.

```sh
pnpm test        # unit tests
pnpm typecheck
```

## Licence

AGPL-3.0-or-later. Engines, puzzles, pieces and sounds come from other open projects, listed in [docs/CREDITS.md](docs/CREDITS.md).
