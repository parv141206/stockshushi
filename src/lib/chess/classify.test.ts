import { describe, expect, it } from "vitest";
import { classify, resultScore } from "./classify";
import { explain, explainBadMove } from "./explain";
import { gameAccuracy, phaseOf } from "./review";
import type { EngineResult, Score } from "./types";

type L = [number | { mate: number }, string];
const result = (fen: string, ...lines: L[]): EngineResult => ({
  fen,
  depth: 14,
  lines: lines.map(([s, pv], i) => ({ multipv: i + 1, depth: 14, pv: pv.split(" "), cp: typeof s === "number" ? s : null, mate: typeof s === "number" ? null : s.mate })),
});
const cp = (n: number): Score => ({ cp: n, mate: null });
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

describe("classify", () => {
  const before = result(START, [30, "e2e4"], [28, "d2d4"]);
  const cls = (playedUci: string, after: number, extra = {}) => classify({ fenBefore: START, playedUci, before, scoreAfter: cp(after), ...extra });
  it("follows the cutoffs for White", () => {
    expect(cls("e2e4", -50)).toBe("best"); // the engine's own move is never punished for search noise
    expect(cls("d2d4", 25)).toBe("excellent");
    expect(cls("a2a3", -10)).toBe("good");
    expect(cls("g2g4", -60)).toBe("inaccuracy");
    expect(cls("g2g4", -150)).toBe("mistake");
    expect(cls("g2g4", -400)).toBe("blunder");
    expect(cls("g2g4", -400, { isBook: true })).toBe("book");
  });
  it("mirrors for Black", () => {
    const b = result(E4, [30, "e7e5"], [35, "c7c5"]);
    expect(classify({ fenBefore: E4, playedUci: "g7g5", before: b, scoreAfter: cp(400) })).toBe("blunder");
    expect(classify({ fenBefore: E4, playedUci: "g7g5", before: b, scoreAfter: cp(-400) })).toBe("excellent");
  });
  it("miss: hands back what the opponent gave", () => {
    const b = result(START, [300, "e2e4"], [30, "d2d4"]);
    expect(classify({ fenBefore: START, playedUci: "a2a3", before: b, scoreAfter: cp(20), prevWinLoss: 25 })).toBe("miss");
    expect(classify({ fenBefore: START, playedUci: "a2a3", before: b, scoreAfter: cp(-300), prevWinLoss: 25 })).toBe("blunder");
    expect(classify({ fenBefore: START, playedUci: "a2a3", before: b, scoreAfter: cp(20), prevWinLoss: 0 })).toBe("blunder");
  });
  it("great only when the alternatives are far worse, and not for a recapture", () => {
    const fen = "r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4";
    const b = result(fen, [20, "d7c6"], [300, "h7h6"]);
    expect(classify({ fenBefore: fen, playedUci: "d7c6", before: b, scoreAfter: cp(20), prevUci: "b5c6" })).toBe("best");
    expect(classify({ fenBefore: START, playedUci: "e2e4", before: result(START, [30, "e2e4"], [-300, "d2d4"]), scoreAfter: cp(30) })).toBe("great");
  });
  it("brilliant needs a sound sacrifice in an open game", () => {
    const fen = "r1bq1rk1/ppp1nppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1";
    const go = (best: number, alt: number) => classify({ fenBefore: fen, playedUci: "d3h7", before: result(fen, [best, "d3h7"], [alt, "e1g1"]), scoreAfter: cp(best) });
    expect(go(250, 60)).toBe("brilliant");
    expect(go(900, 800)).toBe("best"); // already winning
    expect(go(-300, -320)).toBe("best"); // still losing
  });
  it("forced, and scores of finished games", () => {
    const fen = "k7/8/1K6/8/8/8/8/1R6 b - - 0 1";
    expect(classify({ fenBefore: fen, playedUci: "a8b8", before: result(fen, [{ mate: 1 }, "a8b8"]), scoreAfter: { cp: null, mate: 1 } })).toBe("forced");
    expect(resultScore(result("R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"))).toEqual({ cp: null, mate: 1 });
    expect(resultScore(result("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"))).toEqual({ cp: 0, mate: null });
  });
});

describe("explain", () => {
  it("names an undefended piece the reply wins", () => {
    const fen = "3qk3/pppp1ppp/8/8/8/5N2/PPPP1PPP/4K3 w - - 0 1";
    const after = "3qk3/pppp1ppp/8/6N1/8/8/PPPP1PPP/4K3 b - - 1 1";
    const text = explain({ fenBefore: fen, playedUci: "f3g5", before: result(fen, [-500, "f3d4 d7d6"]), after: result(after, [-900, "d8g5 d2d3"]), cls: "blunder" }).text;
    expect(text).toBe("Your knight on g5 has no protection there. Qxg5 wins it. The engine prefers Nd4, keeping about -5.0.");
    expect(explain({ fenBefore: fen, playedUci: "f3g5", before: result(fen, [-500, "f3d4 d7d6"]), after: result(after, [-900, "d8g5 d2d3"]), cls: "blunder", player: "black" }).text).toMatch(/^Their knight/);
  });
  it("a capture with check", () => {
    const fen = "rnb1kb1r/ppqppppp/2p2n2/8/8/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1";
    const after = "rnb1kb1r/ppqppppp/2p2n2/4N3/8/8/PPPP1PPP/RNBQKB1R b KQkq - 1 1";
    const text = explainBadMove(fen, "f3e5", result(fen, [0, "f1e2 d7d6"]), result(after, [-300, "c7e5 f1e2"])).text;
    expect(text).toBe("Your knight on e5 has no protection there. Qxe5+ wins it.");
  });
  it("names a fork, and a piece a quiet reply picks up a move later", () => {
    const fen = "rnbqkb1r/pp1p1ppp/5n2/8/8/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 1";
    const after = "rnbqkb1r/pp1p1ppp/5n2/4N3/8/8/PPP2PPP/RNBQKB1R b KQkq - 1 1";
    const text = explainBadMove(fen, "f3e5", result(fen, [30, "b1c3 d7d6"]), result(after, [-250, "d8a5 b1c3 a5e5 f1e2"])).text;
    expect(text).toBe("This allows Qa5+, forking your king on e1 and knight on e5.");
    const a3 = "rnbqkb1r/pp1p1ppp/5n2/4N3/8/P7/1PP2PPP/RNBQKB1R b KQkq - 0 1";
    const quiet = explainBadMove("rnbqkb1r/pp1p1ppp/5n2/4N3/8/8/PPP2PPP/RNBQKB1R w KQkq - 0 1", "a2a3", result("rnbqkb1r/pp1p1ppp/5n2/4N3/8/8/PPP2PPP/RNBQKB1R w KQkq - 0 1", [30, "e5f3 d7d5"]), result(a3, [-250, "d7d6 b1c3 d6e5 f1e2"])).text;
    expect(quiet).toBe("This lets d6 win your knight on e5.");
  });
  it("a recapture is a trade, and the fork behind it is the real reason", () => {
    const fen = "3rr1k1/ppp2ppp/2nq4/3p4/3Pn1b1/2NQ1NP1/PPP1BPP1/R3R1K1 w - - 9 14";
    const after = "3rr1k1/ppp2ppp/2nq4/3p4/3PN1b1/3Q1NP1/PPP1BPP1/R3R1K1 b - - 0 14";
    const e = explainBadMove(fen, "c3e4", result(fen, [-35, "a2a3 e8e7 e2f1 d8e8"]), result(after, [-441, "d5e4 d3b3 e4f3 e2c4 g4h5 g2f3 a7a6"]));
    expect(e.text).toBe("dxe4 takes back, so the knights are just traded. But now the pawn is forking your queen on d3 and knight on f3.");
    expect(e.arrows).toEqual([{ from: "d5", to: "e4", color: "red" }, { from: "e4", to: "d3", color: "yellow" }, { from: "e4", to: "f3", color: "yellow" }]);
  });
  it("does not draw a capture that only works later in the line", () => {
    const fen = "rn2k1r1/pppbqp2/3bpn2/3pN1p1/3P4/3BPQB1/PPPN1PP1/R3K2R b KQq - 1 11";
    const after = "rn2k1r1/pp1bqp2/3bpn2/2ppN1p1/3P4/3BPQB1/PPPN1PP1/R3K2R w KQq - 0 12";
    const e = explainBadMove(fen, "c7c5", result(fen, [160, "b8c6 e5c6"]), result(after, [450, "d4c5 d6c5 h1h6 c5d6 e1c1 d7a4 f3f6 e7f6 h6f6 b8a6"]));
    expect(e.text).toBe("This allows dxc5. Then, after Bxc5 Rh6 Bd6 O-O-O Ba4, Qxf6 wins your knight on f6 (Qxf6 is met by Rxf6).");
    expect(e.arrows).toEqual([{ from: "d4", to: "c5", color: "red" }, { from: "f6", color: "yellow" }]); // a ring: Qxf6 at once loses the queen
  });
  it("walks past a fair trade to the pawn that lost its guard", () => {
    const fen = "r3r1k1/ppp2ppp/2nq1n2/3p4/3P2b1/5NP1/PPP1BPP1/RN1QR1K1 w - - 5 12";
    const after = "r3r1k1/ppp2ppp/2nq1n2/3p4/3P2b1/6P1/PPP1BPPN/RN1QR1K1 b - - 6 12";
    const e = explainBadMove(fen, "f3h2", result(fen, [-15, "b1d2 e8e6 c2c3 a8e8"]), result(after, [-290, "g4e2 e1e2 e8e2 d1e2 c6d4 e2d2 c7c5 c2c3 d4c6"]));
    expect(e.text).toBe("This allows Bxe2. Then, after Rxe2 Rxe2 Qxe2, Nxd4 wins your pawn on d4, which your knight was guarding from f3.");
    expect(e.arrows.map((a) => a.from + a.to)).toEqual(["g4e2", "d4undefined"]);
  });
  it("mate allowed and mate missed", () => {
    const f = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
    const after = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
    expect(explainBadMove(f, "g2g4", result(f, [-50, "e2e4"]), result(after, [{ mate: -1 }, "d8h4"])).text).toBe("This allows Qh4, which is checkmate.");
    const m = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
    const mAfter = "6k1/5ppp/8/8/8/8/5PPP/1R4K1 b - - 1 1";
    const args = [m, "a1b1", result(m, [{ mate: 1 }, "a1a8"]), result(mAfter, [500, "g7g6"])] as const;
    expect(explainBadMove(...args).text).toBe("There is a mate in 1 here. Look for forcing moves.");
    expect(explain({ fenBefore: m, playedUci: "a1b1", before: args[2], after: args[3], cls: "inaccuracy" }).text).toBe("There was mate in 1 with Ra8#.");
  });
  it("does not call a defended piece hanging, and falls back to the engine line", () => {
    const fen = "rnb1kb1r/pp1ppppp/1qp2n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1";
    const after = "rnb1kb1r/pp1ppppp/1qp2n2/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 1 1";
    const text = explain({ fenBefore: fen, playedUci: "f3e5", before: result(fen, [60, "b1c3 d7d5"]), after: result(after, [-60, "d7d6 e5f3"]), cls: "mistake" }).text;
    expect(text).toBe("The engine prefers Nc3, keeping about +0.6.");
  });
  it("trainers never see the right move", () => {
    const text = explainBadMove(START, "g2g4", result(START, [30, "e2e4 e7e5"]), result("rnbqkbnr/pppppppp/8/8/6P1/8/PPPPPP1P/RNBQKBNR b KQkq - 0 1", [-60, "d7d5 h2h3"])).text;
    expect(text).toBe("The engine answers with d5, and the eval becomes -0.6.");
  });
});

describe("game numbers", () => {
  it("accuracy: perfect play is 100, one blunder hits only its side", () => {
    expect(gameAccuracy(Array(21).fill(cp(20)))).toEqual({ white: 100, black: 100 });
    const a = gameAccuracy([...Array(10).fill(cp(20)), ...Array(11).fill(cp(600))]);
    expect(a.white).toBe(100);
    expect(a.black).toBeLessThan(80);
    expect(gameAccuracy([cp(20), cp(20)]).black).toBe(0); // no moves
  });
  it("phases", () => {
    expect(phaseOf(START, 1)).toBe("opening");
    expect(phaseOf("4k3/pppp4/8/8/8/8/PPPP4/R3K2R w KQ - 0 30", 60)).toBe("endgame");
  });
});
