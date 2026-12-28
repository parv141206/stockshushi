import { describe, expect, it } from "vitest";
import { exchangeGain, findMotif, hangingPieces, isBackRankMate, isTrapped, materialSwing, readBoard, sacrifice, sq } from "./tactics";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("hanging pieces", () => {
  it("finds an undefended knight", () => {
    expect(hangingPieces("4k3/8/3p4/4N3/8/8/8/4K3 b - - 0 1", "w")).toMatchObject([{ type: "n", square: "e5", gain: 3, defended: false }]);
  });
  it("does not flag a knight defended against a queen", () => {
    expect(hangingPieces("4k3/8/8/q3N3/3P4/8/8/4K3 b - - 0 1", "w")).toEqual([]);
  });
  it("flags a defended knight attacked by a pawn", () => {
    expect(hangingPieces("4k3/8/3p4/4N3/3P4/8/8/4K3 b - - 0 1", "w")).toMatchObject([{ square: "e5", gain: 2, defended: true }]);
  });
  it("does not count a pinned attacker", () => {
    // The d7 knight is pinned to its king by the d1 rook, so it cannot take on e5.
    expect(hangingPieces("3k4/3n4/8/4N3/8/8/8/3RK3 b - - 0 1", "w")).toEqual([]);
  });
  it("lets a king take only what is not protected", () => {
    expect(exchangeGain(readBoard("4k3/4R3/8/8/8/8/8/4K3 b - - 0 1"), sq("e7"), "b")).toBe(5);
    expect(exchangeGain(readBoard("4k3/4R3/8/8/8/8/4R3/4K3 b - - 0 1"), sq("e7"), "b")).toBe(0);
  });
  it("sees batteries through the front piece", () => {
    // Two rooks against one defender on d5.
    expect(exchangeGain(readBoard("3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1"), sq("d5"), "w")).toBe(3);
    expect(exchangeGain(readBoard("3rk3/8/8/3n4/8/8/8/3RK3 w - - 0 1"), sq("d5"), "w")).toBe(0);
  });
  it("finds nothing in the start position", () => {
    expect(hangingPieces(START, "w")).toEqual([]);
    expect(hangingPieces(START, "b")).toEqual([]);
  });
});

describe("motifs", () => {
  it("fork of king and rook", () => {
    const m = findMotif("r3k3/8/8/3N4/8/8/8/4K3 w q - 0 1", "d5c7");
    expect(m).toMatchObject({ kind: "fork", targets: [{ square: "e8" }, { square: "a8" }] });
  });
  it("no fork when the knight can simply be taken", () => {
    expect(findMotif("r1b1k3/3q4/8/3N4/8/8/8/4K3 w q - 0 1", "d5c7")).toBeNull();
  });
  it("no fork of two protected pieces of equal value", () => {
    expect(findMotif("4k3/8/2p1p3/1b1n4/8/8/8/2N1K3 w - - 0 1", "c1d3")).toBeNull();
  });
  it("pin to the king", () => {
    expect(findMotif("4k3/8/2n5/8/8/8/4B3/4K3 w - - 0 1", "e2b5")).toMatchObject({ kind: "pin", front: { square: "c6" }, back: { type: "k" } });
  });
  it("no pin when a pawn stands between", () => {
    expect(findMotif("4k3/3p4/2n5/8/8/8/4B3/4K3 w - - 0 1", "e2b5")).toBeNull();
  });
  it("skewer of king and queen", () => {
    expect(findMotif("q7/8/8/3k4/8/8/4B3/4K3 w - - 0 1", "e2f3")).toMatchObject({ kind: "skewer", front: { type: "k" }, back: { square: "a8" } });
  });
  it("discovered attack on the queen", () => {
    expect(findMotif("3qk3/8/8/8/3B4/8/8/3RK3 w - - 0 1", "d4a1")).toMatchObject({ kind: "discovered", by: { square: "d1" }, target: { square: "d8" } });
  });
  it("trapped bishop", () => {
    expect(isTrapped("4k3/8/7p/6p1/5pPB/6PP/8/4K3 w - - 0 1", "h4")).toBe(true); // attacked by g5, only exit is Bxg5
    expect(isTrapped("4k3/8/7p/6p1/7B/7P/8/4K3 w - - 0 1", "h4")).toBe(false); // can go back to g3
    expect(isTrapped("4k3/6p1/7p/8/6PB/6PP/8/4K3 w - - 0 1", "h4")).toBe(false); // not attacked
  });
});

describe("sacrifice", () => {
  it("Greek gift style bishop sac counts", () => {
    expect(sacrifice("r1bq1rk1/ppp1nppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1", "d3h7")).toMatchObject({ type: "b", square: "h7" });
  });
  it("an even trade does not", () => {
    expect(sacrifice("r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4", "b5c6")).toBeNull();
  });
  it("leaving a piece that was already lost does not", () => {
    // Black's knight forks queen and rook. Saving the queen is not a rook sacrifice.
    expect(sacrifice("4k3/8/8/8/8/8/2n5/R3Q1K1 w - - 0 1", "e1d2")).toBeNull();
  });
});

describe("mates and lines", () => {
  it("back rank", () => {
    expect(isBackRankMate("R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1")).toBe(true);
    expect(isBackRankMate("6k1/6Q1/6K1/8/8/8/8/8 b - - 0 1")).toBe(false);
  });
  it("does not count a half finished trade", () => {
    const fen = "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4";
    expect(materialSwing(fen, ["b5c6"], "w")).toBe(0);
    expect(materialSwing(fen, ["b5c6", "d7c6"], "w")).toBe(0);
  });
});
