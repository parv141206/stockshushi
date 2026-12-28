import { describe, expect, it } from "vitest";
import { detectColor, fromChesscom, fromLichess, gameFromPgn, idFromUrl, openingFromEcoUrl, parseGame, speedOf, splitPgn, type ChesscomGame, type LichessGame } from "./pgn";

const A = `[Event "One"]\n[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n[UTCDate "2026.02.03"]\n[UTCTime "10:20:30"]\n[TimeControl "600+5"]\n\n1. e4 {[%clk 0:10:00]} e5 {a note\n[White "not a header"]\nstill a note} 2. Nf3 Nc6 1-0`;
const B = `[Event "Two"]\n[White "Cy"]\n[Black "Ann"]\n[Result "0-1"]\n\n1. d4 d5 (1... Nf6 2. c4) 2. c4 $1 c6 0-1`;

describe("splitPgn", () => {
  it("splits games, with or without blank lines, and ignores tags inside comments", () => {
    expect(splitPgn(`${A}\n\n${B}\n`)).toEqual([A, B]);
    expect(splitPgn(`\uFEFF${A}\r\n${B.replace(/\n/g, "\r\n")}`)).toEqual([A, B]);
  });
  it("takes bare moves as one game and nothing as none", () => {
    expect(splitPgn("1. e4 e5 2. Nf3")).toHaveLength(1);
    expect(splitPgn(" \n\n")).toEqual([]);
  });
});

describe("parseGame", () => {
  it("reads comments, variations and NAGs", () => {
    expect(parseGame(A).sans).toEqual(["e4", "e5", "Nf3", "Nc6"]);
    expect(parseGame(B).sans).toEqual(["d4", "d5", "c4", "c6"]);
  });
  it("refuses nonsense, variants and empty games", () => {
    expect(() => parseGame("1. e4 Ke4")).toThrow(/could not read/);
    expect(() => parseGame(`[Variant "Atomic"]\n\n1. e4 e5`)).toThrow(/standard/);
    expect(() => parseGame(`[Event "x"]\n\n*`)).toThrow(/no moves/);
  });
});

describe("detectColor", () => {
  it("matches any of my names, case ignored", () => {
    expect(detectColor("Ann", "Bob", ["", "aNN"])).toBe("white");
    expect(detectColor("Ann", "Bob", ["bob "])).toBe("black");
  });
  it("is null when neither or both match", () => {
    expect(detectColor("Ann", "Bob", ["", "zed"])).toBeNull();
    expect(detectColor("Ann", "ann", ["ann"])).toBeNull();
  });
});

describe("mapping", () => {
  it("maps pasted games with a stable id", () => {
    const g = gameFromPgn(parseGame(A), "black");
    expect(g).toMatchObject({ source: "pgn", white: "Ann", black: "Bob", result: "1-0", speed: "rapid", myColor: "black", playedAt: Date.UTC(2026, 1, 3, 10, 20, 30) });
    expect(gameFromPgn(parseGame(A), "white").id).toBe(g.id);
    expect(gameFromPgn(parseGame(B), "white").id).not.toBe(g.id);
  });
  it("reads time controls", () => {
    expect(["60", "180+2", "600", "1800+30", "1/86400", "-"].map(speedOf)).toEqual(["bullet", "blitz", "rapid", "rapid", "daily", null]);
  });
  it("reads ids and opening names from links", () => {
    expect(idFromUrl("https://www.chess.com/game/live/123")).toEqual({ id: "cc-live-123", source: "chesscom" });
    expect(idFromUrl("https://www.chess.com/game/live/82282996-91e2-11de-8000-000000010001")).toBeNull();
    expect(idFromUrl("https://lichess.org/abcdEFGH")?.id).toBe("li-abcdEFGH");
    expect(idFromUrl("https://lichess.org/game/abcdEFGH")?.id).toBe("li-abcdEFGH");
    expect(openingFromEcoUrl("https://www.chess.com/openings/Caro-Kann-Defense-Exchange-Variation-3...cxd5-4.Bd3")).toBe("Caro-Kann Defense Exchange Variation");
    expect(openingFromEcoUrl("https://www.chess.com/openings/Undefined")).toBe("Undefined");
  });
  it("maps chess.com games and skips variants", () => {
    const raw: ChesscomGame = { url: "https://www.chess.com/game/live/77", rules: "chess", time_class: "blitz", end_time: 1_700_000_000, pgn: A, white: { username: "Ann", rating: 1310, result: "resigned" }, black: { username: "Bob", rating: 1290, result: "win" } };
    expect(fromChesscom(raw, "ann")).toMatchObject({ id: "cc-live-77", source: "chesscom", myColor: "white", result: "0-1", whiteElo: 1310, speed: "blitz", playedAt: 1_700_000_000_000 });
    expect(fromChesscom({ ...raw, white: { ...raw.white, result: "agreed" }, black: { ...raw.black, result: "agreed" } }, "bob")?.result).toBe("1/2-1/2");
    expect(fromChesscom({ ...raw, rules: "chess960" }, "ann")).toBeNull();
  });
  it("maps Lichess games, engine opponents included", () => {
    const raw: LichessGame = { id: "abcdEFGH", variant: "standard", speed: "correspondence", createdAt: 5, status: "mate", winner: "black", players: { white: { aiLevel: 3 }, black: { user: { name: "Ann" }, rating: 1500 } }, opening: { eco: "C20", name: "King's Pawn Game" }, pgn: A };
    expect(fromLichess(raw, "ANN")).toMatchObject({ id: "li-abcdEFGH", white: "Stockfish level 3", myColor: "black", result: "0-1", speed: "daily", opening: "King's Pawn Game" });
    expect(fromLichess({ ...raw, variant: "chess960" }, "ann")).toBeNull();
  });
});
