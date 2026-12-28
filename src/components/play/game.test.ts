import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { canTakeback, fenProblem, newGame, outcome, replay, START, takeback, toPgn, type GameState } from "./game";

const game = (moves: string, o: Partial<GameState> = {}): GameState => ({ ...newGame({ startFen: START, label: "", color: "white", elo: 1300, coach: false }), moves: moves.split(" ").filter(Boolean), ...o });
const end = (g: GameState) => outcome(g, replay(g));

it("ends games by every rule", () => {
  expect(end(game("e2e4 e7e5"))).toBeNull();
  expect(end(game("f2f3 e7e5 g2g4 d8h4"))).toMatchObject({ result: "0-1", mine: "loss", reason: "Checkmate" });
  expect(end(game("e2e4", { resigned: true }))).toMatchObject({ result: "0-1", mine: "loss", reason: "Resignation" });
  expect(end(game("g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8"))).toMatchObject({ mine: "draw", reason: "The same position three times" });
  expect(end(game("", { startFen: "7k/5Q2/8/8/8/8/8/K6b b - - 0 1", moves: [] }))).toBeNull();
  expect(end(game("", { startFen: "7k/8/8/8/8/8/6p1/K5N1 b - - 0 1", moves: ["h8h7"] }))).toBeNull();
  expect(end(game("", { startFen: "7k/8/5Q2/8/8/8/8/K7 w - - 0 1", moves: ["f6f7"] }))).toMatchObject({ mine: "draw", reason: "Stalemate" });
  expect(end(game("", { startFen: "7k/8/8/8/8/8/1p6/K7 w - - 0 1", moves: ["a1b2"] }))).toMatchObject({ mine: "draw", reason: "Not enough pieces to mate" });
  expect(end(game("", { startFen: "7k/8/8/8/8/8/R7/K7 w - - 99 80", moves: ["a2b2"] }))).toMatchObject({ mine: "draw", reason: "Fifty moves without a capture or pawn move" });
});
it("takes back to my own turn", () => {
  expect(takeback(game("e2e4 e7e5")).moves).toEqual([]);
  expect(takeback(game("e2e4 e7e5 g1f3")).moves).toEqual(["e2e4", "e7e5"]);
  expect(canTakeback(game("e2e4", { color: "black" }))).toBe(false);
  expect(takeback(game("e2e4 e7e5 g1f3", { color: "black" })).moves).toEqual(["e2e4"]);
});
it("writes a PGN that loads again, custom start included", () => {
  const fen = "rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3";
  const g = game("", { startFen: fen, color: "black", moves: ["c7c5", "c2c3"], resigned: true, label: 'French "Advance"' });
  const pgn = toPgn(g, end(g)!, "Sam", 1300);
  const c = new Chess();
  c.loadPgn(pgn);
  expect(c.fen()).toBe(replay(g).fen());
  expect(c.getHeaders()).toMatchObject({ SetUp: "1", FEN: fen, White: "Maia 1300", Black: "Sam", Result: "1-0" });
  expect(pgn.trim().endsWith("1-0")).toBe(true);
});
it("rejects positions that cannot be played", () => {
  expect(fenProblem("nonsense")).toBeTruthy();
  expect(fenProblem("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toContain("already over");
  expect(fenProblem(START)).toBeNull();
});
