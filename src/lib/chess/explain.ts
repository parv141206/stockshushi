import { Chess } from "chess.js";
import { resultScore, sideToMove } from "./classify";
import { formatScore, winPercentFor } from "./score";
import {
  attackers, exchangeGain, findMotif, isBackRankMate, materialSwing, type Motif, NAME, play, pvToSan, readBoard, sacrifice, sq, type Target, VALUE,
} from "./tactics";
import type { Color, EngineResult, MoveClass, Score } from "./types";

export interface ExplainInput {
  fenBefore: string;
  playedUci: string;
  /** Search of fenBefore and of the position after the move. */
  before: EngineResult;
  after: EngineResult;
  cls: MoveClass;
  /** The user's side. Moves by the other side then say "their". Without it the mover is "you". */
  player?: Color;
  /** The opponent just captured on the square this move captures on. */
  recapture?: boolean;
}

const BAD: MoveClass[] = ["inaccuracy", "mistake", "miss", "blunder"];

/** One or two short sentences. Facts come from the board or from the engine's line, never from a hunch. */
export function explain(input: ExplainInput): string {
  const { fenBefore, playedUci, before, after, cls } = input;
  const c = context(input);
  if (cls === "book") return "A known book move.";
  if (cls === "forced") return "The only legal move.";
  if (c.san.endsWith("#")) return "Checkmate. Nicely done.";
  if (BAD.includes(cls)) return [whyBad(c), betterWas(c)].filter(Boolean).join(" ");

  const missedMate = c.bestMate > 0 && !(c.afterMate > 0);
  if (missedMate) return `Still fine, but there was mate in ${c.bestMate} with ${c.bestSan}.`;

  if (cls === "brilliant") {
    const s = sacrifice(fenBefore, playedUci);
    if (s) return `A real sacrifice: the ${NAME[s.type]} on ${s.square} can be taken, but the engine still approves (${formatScore(resultScore(after))}).`;
  }
  const alt = before.lines.find((l) => l.pv[0] !== playedUci);
  if (cls === "great" && alt) {
    return `The one move that works here. Next best was ${pvToSan(fenBefore, alt.pv, 1)[0]}, at ${formatScore(alt)}.`;
  }

  const good = input.recapture ? `Takes back on ${c.move.to}.` : whyGood(c);
  if (good) return good;
  if (c.bestSan && before.lines[0]?.pv[0] !== playedUci) {
    return cls === "excellent" ? `Very close to the engine's first choice, ${c.bestSan}.` : `A solid move. The engine likes ${c.bestSan} a little more.`;
  }
  return `The engine's first choice, at ${formatScore(resultScore(after))}.`;
}

/** For trainers: why a move is bad, without giving away the right one. */
export function explainBadMove(fen: string, playedUci: string, before: EngineResult, after: EngineResult): string {
  const c = context({ fenBefore: fen, playedUci, before, after });
  const why = whyBad(c);
  if (why) return why;
  if (c.bestMate > 0 && !(c.afterMate > 0)) return `There is a mate in ${c.bestMate} here. Look for forcing moves.`;
  if (c.bestNet !== null && c.bestNet >= 1 && c.bestNet > (c.playedNet ?? 0)) return "This misses a chance to win material.";
  const s = formatScore(c.scoreAfter);
  return c.replySan ? `The engine answers with ${c.replySan}, and the eval becomes ${s}.` : `The eval becomes ${s} after this.`;
}

type Context = ReturnType<typeof context>;

function context({ fenBefore, playedUci, before, after, player }: Omit<ExplainInput, "cls">) {
  const g = new Chess(fenBefore);
  const turn = g.turn();
  const color = sideToMove(fenBefore);
  const move = play(g, playedUci);
  const sign = color === "white" ? 1 : -1;
  const reply = after.lines[0]?.pv ?? [];
  const taken = (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);
  const swing = materialSwing(g.fen(), reply, turn);
  const mine = !player || player === color ? "your" : "their";
  return {
    fenBefore, playedUci, before, after, turn, color, move,
    fenAfter: g.fen(),
    san: move.san,
    mine,
    yours: mine === "your" ? "their" : "your",
    scoreAfter: resultScore(after) as Score,
    /** Mover's view: positive = the mover mates. 0 = no mate. */
    bestMate: (before.lines[0]?.mate ?? 0) * sign,
    afterMate: (after.lines[0]?.mate ?? 0) * sign,
    bestSan: pvToSan(fenBefore, before.lines[0]?.pv ?? [], 1)[0],
    reply,
    replySan: pvToSan(g.fen(), reply, 1)[0],
    /** Material the mover ends up winning or losing, counted from before the move. */
    playedNet: swing === null ? null : swing + taken,
    bestNet: before.lines[0] ? materialSwing(fenBefore, before.lines[0].pv, turn) : null,
  };
}

function whyBad(c: Context): string | null {
  if (c.afterMate < 0 && c.bestMate >= 0 && c.replySan) {
    const g = new Chess(c.fenAfter);
    for (const uci of c.reply) play(g, uci);
    const how = isBackRankMate(g.fen()) ? " The back rank is too weak." : "";
    return (c.afterMate === -1 ? `This allows ${c.replySan.replace("#", "")}, which is checkmate.` : `This allows a forced mate in ${-c.afterMate}, starting with ${c.replySan}.`) + how;
  }
  if (new Chess(c.fenAfter).isStalemate()) return "This is stalemate, so the game ends in a draw.";
  return losesMaterial(c) ?? losesCastling(c) ?? earlyQueen(c);
}

function losesMaterial(c: Context): string | null {
  if (c.playedNet === null || !c.replySan) return null;
  const lost = -c.playedNet;
  // The line must really cost material, and the best move must not have cost the same.
  if (lost < 1 || (c.bestNet !== null && c.bestNet - c.playedNet < 1)) return null;

  const board = readBoard(c.fenAfter);
  const first = c.reply[0]!;
  const g = new Chess(c.fenAfter);
  const enemy = g.turn();
  const m = play(g, first);

  if (m.captured && !m.isEnPassant()) {
    const name = NAME[m.captured];
    const wins = lost >= VALUE[m.captured];
    const it = wins ? "wins it" : "wins material";
    const defended = attackers(board, sq(m.to), c.turn).length > 0;
    if (exchangeGain(board, sq(m.to), enemy) > 0) {
      const piece = `${c.mine} ${name} on ${m.to}`;
      if (m.to === c.move.to) return `${cap(piece)} ${defended ? "is not safe there" : "has no protection there"}. ${c.replySan} ${it}.`;
      const old = readBoard(c.fenBefore);
      const wasHanging = old[sq(m.to)] !== null && exchangeGain(old, sq(m.to), enemy) > 0;
      if (wasHanging) return `This leaves ${piece} under attack, and ${c.replySan} ${it}.`;
      return `This leaves ${piece} ${defended ? "without enough protection" : "undefended"}, and ${c.replySan} ${it}.`;
    }
    return `This allows ${c.replySan}, which ${lost === 1 ? "wins a pawn" : "wins material"} in the engine's line.`;
  }

  const motif = findMotif(c.fenAfter, first);
  if (motif && lost >= 2) return `This allows ${c.replySan}, ${describe(motif, c.mine)}.`;

  // A quiet reply that picks up a piece next move: name the piece the line really takes.
  if (c.reply.length >= 3) {
    play(g, c.reply[1]!);
    const target = board[sq(c.reply[2]!.slice(2))];
    const next = play(g, c.reply[2]!);
    if (next.captured && target?.color === c.turn && target.type === next.captured && lost >= VALUE[target.type]) {
      return `This lets ${c.replySan} win ${c.mine} ${NAME[target.type]} on ${next.to}.`;
    }
  }
  return `After ${c.replySan} the engine's line wins ${lost === 1 ? "a pawn" : "material"}.`;
}

function losesCastling(c: Context): string | null {
  if (c.move.isKingsideCastle() || c.move.isQueensideCastle() || c.move.piece !== "k") return null;
  const had = c.fenBefore.split(" ")[2]!;
  if (!(c.turn === "w" ? /[KQ]/ : /[kq]/).test(had) || !/q/i.test(c.fenAfter.split(" ")[0]!)) return null;
  return `Moving the king gives up the right to castle.`;
}

function earlyQueen(c: Context): string | null {
  if (c.move.piece !== "q" || Number(c.fenBefore.split(" ")[5]) > 8 || !c.replySan) return null;
  const board = readBoard(c.fenAfter);
  const home = c.turn === "w" ? ["b1", "g1", "c1", "f1"] : ["b8", "g8", "c8", "f8"];
  const undeveloped = home.filter((s) => board[sq(s)]?.color === c.turn && "nb".includes(board[sq(s)]!.type)).length;
  const g = new Chess(c.fenAfter);
  const reply = play(g, c.reply[0]!);
  const chased = attackers(readBoard(g.fen()), sq(c.move.to), g.turn() === "w" ? "b" : "w").includes(sq(reply.to));
  if (undeveloped < 3 || !chased) return null;
  return `The queen comes out early, and ${c.replySan} attacks it while developing.`.replace(" while developing", "nb".includes(reply.piece) ? " while developing" : "");
}

/** The second sentence in a review: what to play instead. */
function betterWas(c: Context): string {
  if (!c.bestSan || !c.before.lines[0]) return "";
  if (c.bestMate > 0 && !(c.afterMate > 0)) return `There was mate in ${c.bestMate} with ${c.bestSan}.`;
  if (c.bestNet !== null && c.bestNet >= 1 && c.bestNet - (c.playedNet ?? 0) >= 1) {
    const uci = c.before.lines[0].pv[0]!;
    const target = readBoard(c.fenBefore)[sq(uci.slice(2))];
    if (target && c.bestNet >= VALUE[target.type]) return `${c.bestSan} would win ${target.type === "p" ? "a pawn" : `the ${NAME[target.type]}`}.`;
    const motif = c.bestNet >= 2 ? findMotif(c.fenBefore, uci) : null;
    if (motif) return `Better was ${c.bestSan}, ${describe(motif, c.yours)}.`;
    return `Better was ${c.bestSan}, which wins ${c.bestNet === 1 ? "a pawn" : "material"} in the engine's line.`;
  }
  return `The engine prefers ${c.bestSan}, keeping about ${formatScore(c.before.lines[0])}.`;
}

function whyGood(c: Context): string | null {
  const kept = winPercentFor(c.scoreAfter, c.color);
  if (c.move.captured && !c.move.isEnPassant() && c.playedNet !== null) {
    const gain = exchangeGain(readBoard(c.fenBefore), sq(c.move.to), c.turn);
    if (gain >= VALUE[c.move.captured] && c.playedNet >= VALUE[c.move.captured]) return `This wins the ${NAME[c.move.captured]} on ${c.move.to}.`;
  }
  if (kept >= 45) {
    const motif = findMotif(c.fenBefore, c.playedUci);
    if (motif) return `${cap(describe(motif, c.yours))}.`;
  }
  if (c.move.isKingsideCastle() || c.move.isQueensideCastle()) return "Castling brings the king to safety and the rook into play.";
  return null;
}

/** Reads after "This allows Nc7+, ..." and, capitalised, on its own. `whose` owns the pieces under attack. */
function describe(m: Motif, whose: string): string {
  const at = (t: Target) => `${NAME[t.type]} on ${t.square}`;
  switch (m.kind) {
    case "fork":
      return `forking ${whose} ${m.targets.slice(0, 2).map(at).join(" and ")}`;
    case "pin":
      return `pinning ${whose} ${at(m.front)} to the ${NAME[m.back.type]}`;
    case "skewer":
      return `a skewer: ${whose} ${at(m.front)} has to move and the ${at(m.back)} falls`;
    case "discovered":
      return `opening an attack from the ${at(m.by)} on ${whose} ${at(m.target)}`;
    case "trapped":
      return `attacking ${whose} ${at(m.target)}, which has no safe square`;
  }
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
