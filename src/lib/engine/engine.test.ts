import { describe, expect, it } from "vitest";
import { boardTokens, maiaElo, mirrorMove, sample } from "./maia";
import { parseInfo } from "./stockfish";

describe("stockfish output", () => {
  const line = "info depth 14 seldepth 20 multipv 2 score cp 31 nodes 9 nps 9 hashfull 1 tbhits 0 time 1 pv e2e4 e7e5";
  it("reads scores in White's view", () => {
    expect(parseInfo(line, 1)).toEqual({ depth: 14, multipv: 2, cp: 31, mate: null, pv: ["e2e4", "e7e5"] });
    expect(parseInfo(line, -1)?.cp).toBe(-31);
    expect(parseInfo(line.replace("cp 31", "mate -3"), -1)).toMatchObject({ cp: null, mate: 3 });
    expect(Object.is(parseInfo(line.replace("cp 31", "cp 0"), -1)?.cp, 0)).toBe(true);
  });
  it("skips half-known scores", () => {
    expect(parseInfo(line.replace("cp 31", "cp 31 lowerbound"), 1)).toBeNull();
    expect(parseInfo("info depth 14 currmove e2e4 currmovenumber 1", 1)).toBeNull();
  });
});

describe("maia input", () => {
  it("shows Black the same board White would see", () => {
    const white = "rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2";
    const black = "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2";
    expect(boardTokens(black)).toEqual(boardTokens(white));
    expect(mirrorMove("e7e8q")).toBe("e2e1q");
  });
  it("never samples very unlikely moves", () => {
    const policy = [{ uci: "a", p: 0.7 }, { uci: "b", p: 0.29 }, { uci: "c", p: 0.01 }];
    expect(sample(policy, () => 0)).toBe("a");
    expect(sample(policy, () => 0.9999)).toBe("b");
  });
  it("converts ratings without jumps", () => {
    expect([maiaElo(1300), maiaElo(1500), maiaElo(2200)]).toEqual([1550, 1750, 2250]);
  });
});
