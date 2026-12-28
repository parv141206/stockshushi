import { describe, expect, it } from "vitest";
import { newGame, outcome, replay, START, toPgn } from "@/components/play/game";
import { exportGame } from "./export";
import { gameFromPgn, parseGame, splitPgn } from "./pgn";

const mate = { ...newGame({ startFen: START, label: "", color: "white", elo: 1200, coach: true }), moves: ["f2f3", "e7e5", "g2g4", "d8h4"] };
const CC = `[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2026.12.20"]\n[Round "-"]\n[White "someone"]\n[Black "other"]\n[Result "1-0"]\n[ECO "B12"]\n[UTCDate "2026.12.20"]\n[UTCTime "10:11:12"]\n[WhiteElo "1210"]\n[BlackElo "1198"]\n[TimeControl "600"]\n[Termination "someone won by resignation"]\n[Link "https://www.chess.com/game/live/123456"]\n\n1. e4 {[%clk 0:09:59.1]} 1... c6 {[%clk 0:09:58]} 2. d4 {[%clk 0:09:50]} 2... d5 {[%clk 0:09:40.5]} 1-0`;

describe("PGN export", () => {
  it("writes a game played here the way chess.com does, and reads it back", () => {
    const pgn = toPgn(mate, outcome(mate, replay(mate))!, 'Pa"rv', 1250, new Date(Date.UTC(2026, 11, 28, 9, 5, 7)));
    const row = { ...gameFromPgn(parseGame(pgn), "white"), source: "stockshushi" } as Parameters<typeof exportGame>[0];
    const out = exportGame(row);
    expect(out.split("\n").slice(0, 7)).toEqual(['[Event "Casual game"]', '[Site "StockShushi"]', '[Date "2026.12.28"]', '[Round "-"]', '[White "Parv"]', '[Black "Shushi"]', '[Result "0-1"]']);
    expect(out).toContain('[UTCTime "09:05:07"]');
    expect(out).toContain('[Termination "Shushi won by checkmate"]');
    expect(out.trimEnd().split("\n").at(-1)).toBe("1. f3 e5 2. g4 Qh4# 0-1");
    const back = gameFromPgn(parseGame(out), "white");
    expect(back).toMatchObject({ white: "Parv", black: "Shushi", whiteElo: 1250, blackElo: 1200, result: "0-1", playedAt: Date.UTC(2026, 11, 28, 9, 5, 7) });
  });
  it("keeps a chess.com game as it was, clocks and link included", () => {
    const row = gameFromPgn(parseGame(CC), "white") as Parameters<typeof exportGame>[0];
    expect(exportGame(row)).toBe(`${CC}\n`);
    expect(splitPgn([exportGame(row), exportGame(row)].join("\n\n"))).toHaveLength(2);
  });
  it("gives a bare move list tags, and keeps the start position of a practice game", () => {
    const bare = exportGame(gameFromPgn(parseGame("1. e4 {good} e5 2. Nf3 *"), "white") as Parameters<typeof exportGame>[0]);
    expect(bare).toContain('[White "White"]');
    expect(bare).toContain("{good}");
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const g = { ...newGame({ startFen: fen, label: "Pawn", color: "white", elo: 1200, coach: false }), moves: ["e2e4", "e8e7"], resigned: true };
    const out = toPgn(g, outcome(g, replay(g))!, "A", 1200);
    expect(out).toContain(`[SetUp "1"]\n[FEN "${fen}"]`);
    expect(parseGame(out).sans).toEqual(["e4", "Ke7"]);
  });
});
