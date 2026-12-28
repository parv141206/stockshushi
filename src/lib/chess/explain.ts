import { Chess } from "chess.js";
import { resultScore, sideToMove } from "./classify";
import { formatScore, winPercentFor } from "./score";
import {
  attackers, captureGain, exchangeGain, findMotif, isBackRankMate, materialAtEnd, materialSwing, type Motif, NAME, play, pvToSan, readBoard, sacrifice, sq, type Target, VALUE,
} from "./tactics";
import type { Arrow, Color, EngineResult, Explanation, MoveClass, Score } from "./types";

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

const say = (text: string, arrows: Arrow[] = []): Explanation => ({ text, arrows });
const arrow = (uci: string, color: Arrow["color"]): Arrow => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), color });

/** One or two short sentences. Facts come from the board or from the engine's line, never from a hunch. */
export function explain(input: ExplainInput): Explanation {
  const { fenBefore, playedUci, before, after, cls } = input;
  const c = context(input);
  if (cls === "book") return say("A known book move.");
  if (cls === "forced") return say("The only legal move.");
  if (c.san.endsWith("#")) return say("Checkmate. Nicely done.");
  if (BAD.includes(cls)) {
    const why = whyBad(c);
    return say([why?.text, betterWas(c)].filter(Boolean).join(" "), why?.arrows);
  }

  const missedMate = c.bestMate > 0 && !(c.afterMate > 0);
  if (missedMate) return say(`Still fine, but there was mate in ${c.bestMate} with ${c.bestSan}.`);

  if (cls === "brilliant") {
    const s = sacrifice(fenBefore, playedUci);
    if (s) return say(`A real sacrifice: the ${NAME[s.type]} on ${s.square} can be taken, but the engine still approves (${formatScore(resultScore(after))}).`);
  }
  const alt = before.lines.find((l) => l.pv[0] !== playedUci);
  if (cls === "great" && alt) {
    return say(`The one move that works here. Next best was ${pvToSan(fenBefore, alt.pv, 1)[0]}, at ${formatScore(alt)}.`);
  }

  const good = input.recapture ? say(`Takes back on ${c.move.to}.`) : whyGood(c);
  if (good) return good;
  if (c.bestSan && before.lines[0]?.pv[0] !== playedUci) {
    return say(cls === "excellent" ? `Very close to the engine's first choice, ${c.bestSan}.` : `A solid move. The engine likes ${c.bestSan} a little more.`);
  }
  return say("The engine's first choice.");
}

/** For trainers: why a move is bad, without giving away the right one. */
export function explainBadMove(fen: string, playedUci: string, before: EngineResult, after: EngineResult): Explanation {
  const c = context({ fenBefore: fen, playedUci, before, after });
  const why = whyBad(c);
  if (why) return why;
  if (c.bestMate > 0 && !(c.afterMate > 0)) return say(`There is a mate in ${c.bestMate} here. Look for forcing moves.`);
  if (c.bestNet !== null && c.bestNet >= 1 && c.bestNet > (c.playedNet ?? 0)) return say("This misses a chance to win material.");
  const s = formatScore(c.scoreAfter);
  return c.replySan ? say(`The engine answers with ${c.replySan}, and the eval becomes ${s}.`, [arrow(c.reply[0]!, "red")]) : say(`The eval becomes ${s} after this.`);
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
  const calm = materialSwing(g.fen(), reply, turn);
  const best = before.lines[0];
  const scoreAfter = resultScore(after) as Score;
  /** Pawns the engine takes off for this move. Null when a mate is involved. */
  const drop = best?.cp != null && scoreAfter.cp !== null ? ((best.cp - scoreAfter.cp) * sign) / 100 : null;
  // The last calm moment can come before the damage. When the eval says something big was lost, count to the end of the line.
  const unclear = calm === null || calm + taken > -1;
  const swing = unclear && reply.length > 1 && drop !== null && drop >= 1.5 ? materialAtEnd(g.fen(), reply, turn) : calm;
  const mine = !player || player === color ? "your" : "their";
  return {
    fenBefore, playedUci, before, after, turn, color, move,
    fenAfter: g.fen(),
    san: move.san,
    mine,
    yours: mine === "your" ? "their" : "your",
    scoreAfter,
    drop,
    taken,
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

function whyBad(c: Context): Explanation | null {
  if (c.afterMate < 0 && c.bestMate >= 0 && c.replySan) {
    const g = new Chess(c.fenAfter);
    for (const uci of c.reply) play(g, uci);
    const how = isBackRankMate(g.fen()) ? " The back rank is too weak." : "";
    return say((c.afterMate === -1 ? `This allows ${c.replySan.replace("#", "")}, which is checkmate.` : `This allows a forced mate in ${-c.afterMate}, starting with ${c.replySan}.`) + how, [arrow(c.reply[0]!, "red")]);
  }
  if (new Chess(c.fenAfter).isStalemate()) return say("This is stalemate, so the game ends in a draw.");
  return losesMaterial(c) ?? losesCastling(c) ?? earlyQueen(c);
}

function losesMaterial(c: Context): Explanation | null {
  if (c.playedNet === null || !c.replySan) return null;
  const lost = -c.playedNet;
  // The line must really cost material, and the best move must not have cost the same.
  if (lost < 1 || (c.bestNet !== null && c.bestNet - c.playedNet < 1)) return null;

  const board = readBoard(c.fenAfter);
  const first = c.reply[0]!;
  const red = arrow(first, "red");
  const g = new Chess(c.fenAfter);
  const enemy = g.turn();
  const m = play(g, first);
  const motif = lost >= 2 || (c.drop !== null && c.drop >= 1.5) ? findMotif(c.fenAfter, first) : null;
  const later = laterLoss(c, lost);
  const vague = `the engine's line wins ${lost === 1 ? "a pawn" : "material"}`;

  if (m.captured && !m.isEnPassant()) {
    const name = NAME[m.captured];
    const gain = exchangeGain(board, sq(m.to), enemy);
    const back = m.to === c.move.to && c.taken > 0;

    if (back) {
      // Both sides took something on this square. Only the difference is a loss.
      const got = c.move.captured ? NAME[c.move.captured] : null;
      if (gain > c.taken && got) {
        if (gain === VALUE[m.captured]) return say(`${c.replySan} takes back, so this gives up ${c.mine} ${name} for a ${got}.`, [red]);
        return say(`The trades on ${m.to} cost more than the ${got} is worth. ${c.replySan} takes back.`, [red]);
      }
      const even = got === name ? `, so the ${name}s are just traded` : got && VALUE[m.captured] === c.taken ? `, a fair trade of ${name} for ${got}` : "";
      const intro = `${c.replySan} takes back${even}.`;
      if (motif) return say(`${intro} But now the ${NAME[m.piece]} is ${describe(motif, c.mine)}.`.replace("is a skewer:", "makes a skewer:"), [red, ...motifArrows(motif, m.to)]);
      if (later) return say(`${intro} The trouble comes later: ${later.text}.`, [red, ...later.arrows]);
      return say(`${intro} But further on ${vague}.`, [red]);
    }

    if (gain > 0) {
      const wins = lost < gain ? "wins material" : gain === VALUE[m.captured] ? "wins it" : gain === VALUE[m.captured] - VALUE[m.piece] ? `wins it for a ${NAME[m.piece]}` : "wins material";
      const defended = attackers(board, sq(m.to), c.turn).length > 0;
      const piece = `${c.mine} ${name} on ${m.to}`;
      if (m.to === c.move.to) return say(`${cap(piece)} ${defended ? "is not safe there" : "has no protection there"}. ${c.replySan} ${wins}.`, [red]);
      const old = readBoard(c.fenBefore);
      const wasHanging = old[sq(m.to)] !== null && exchangeGain(old, sq(m.to), enemy) > 0;
      if (wasHanging) return say(`This leaves ${piece} under attack, and ${c.replySan} ${wins}.`, [red]);
      return say(`This leaves ${piece} ${defended ? "without enough protection" : "undefended"}, and ${c.replySan} ${wins}.`, [red]);
    }
    if (motif) return say(`This allows ${c.replySan}, ${describe(motif, c.mine)}.`, [red, ...motifArrows(motif, m.to)]);
    if (later) return say(`This allows ${c.replySan}. Then, ${later.text}.`, [red, ...later.arrows]);
    return say(`This allows ${c.replySan}, and further on ${vague}.`, [red]);
  }

  if (motif) return say(`This allows ${c.replySan}, ${describe(motif, c.mine)}.`, [red, ...motifArrows(motif, m.to)]);

  // A quiet reply that picks up a piece next move: name the piece the line really takes.
  if (c.reply.length >= 3) {
    play(g, c.reply[1]!);
    const target = board[sq(c.reply[2]!.slice(2))];
    const next = play(g, c.reply[2]!);
    if (next.captured && target?.color === c.turn && target.type === next.captured && lost >= VALUE[target.type]) {
      return say(`This lets ${c.replySan} win ${c.mine} ${NAME[target.type]} on ${next.to}.`, [red, next.from === m.to ? arrow(c.reply[2]!, "yellow") : { from: next.to, color: "yellow" }]);
    }
  }
  if (later) return say(`This allows ${c.replySan}. Then, ${later.text}.`, [red, ...later.arrows]);
  return say(`After ${c.replySan} ${vague}.`, [red]);
}

/** The first capture after the opening reply that really wins something, as opposed to one half of a trade. */
function laterLoss(c: Context, lost: number): Explanation | null {
  const g = new Chess(c.fenAfter);
  const now = readBoard(c.fenAfter);
  const old = readBoard(c.fenBefore);
  let prev = play(g, c.reply[0]!);
  /** What is played between the reply and the capture. */
  const path: string[] = [];
  for (let i = 1; i < Math.min(c.reply.length, 9); i++) {
    const board = readBoard(g.fen());
    const uci = c.reply[i]!;
    const m = play(g, uci);
    if (i % 2 === 0 && m.captured && !m.isEnPassant()) {
      const got = prev.captured && prev.to === m.to ? VALUE[prev.captured] : 0;
      const gain = exchangeGain(board, sq(m.to), m.color) - got;
      if (gain > 0 && gain <= lost) {
        const target = sq(m.to);
        const same = (b: typeof now) => b[target]?.color === c.turn && b[target]!.type === m.captured;
        const guard = same(old) && attackers(old, target, c.turn).includes(sq(c.move.from)) && !attackers(now, target, c.turn).includes(sq(c.move.to));
        const what = gain === VALUE[m.captured] ? `wins ${c.mine} ${NAME[m.captured]} on ${m.to}` : `wins material on ${m.to}`;
        const mover = now[sq(m.from)];
        // The capture may only work once the moves before it are played, so say them, and say why the capturer is safe.
        const lead = path.length <= 5 ? `after ${path.join(" ")}, ` : "a few moves later, ";
        const [take, back] = pvToSan(g.fen(), c.reply.slice(i + 1), 2);
        const backed = VALUE[m.piece] > VALUE[m.captured] && take && back && c.reply[i + 1]!.slice(2, 4) === m.to && c.reply[i + 2]!.slice(2, 4) === m.to ? ` (${take} is met by ${back})` : "";
        return say(`${lead}${m.san} ${what}${backed}${guard ? `, which ${c.mine} ${NAME[c.move.piece]} was guarding from ${c.move.from}` : ""}`,
          // An arrow reads as "play this now", so it needs a capture that already pays on the board the user sees. Otherwise only ring the piece.
          mover?.color === m.color && mover.type === m.piece && same(now) && attackers(now, target, m.color).includes(sq(m.from)) && (captureGain(now, sq(m.from), target) ?? 0) > 0 ? [arrow(uci, "yellow")] : same(now) ? [{ from: m.to, color: "yellow" }] : []);
      }
    }
    prev = m;
    path.push(m.san);
  }
  return null;
}

/** Lines from the piece that makes the threat to what it threatens. */
function motifArrows(m: Motif, from: string): Arrow[] {
  const to = (t: Target, by = from): Arrow => ({ from: by, to: t.square, color: "yellow" });
  switch (m.kind) {
    case "fork": return m.targets.slice(0, 2).map((t) => to(t));
    case "pin": case "skewer": return [to(m.back)];
    case "discovered": return [to(m.target, m.by.square)];
    case "trapped": return [to(m.target)];
  }
}

function losesCastling(c: Context): Explanation | null {
  if (c.move.isKingsideCastle() || c.move.isQueensideCastle() || c.move.piece !== "k") return null;
  const had = c.fenBefore.split(" ")[2]!;
  if (!(c.turn === "w" ? /[KQ]/ : /[kq]/).test(had) || !/q/i.test(c.fenAfter.split(" ")[0]!)) return null;
  return say("Moving the king gives up the right to castle.");
}

function earlyQueen(c: Context): Explanation | null {
  if (c.move.piece !== "q" || Number(c.fenBefore.split(" ")[5]) > 8 || !c.replySan) return null;
  const board = readBoard(c.fenAfter);
  const home = c.turn === "w" ? ["b1", "g1", "c1", "f1"] : ["b8", "g8", "c8", "f8"];
  const undeveloped = home.filter((s) => board[sq(s)]?.color === c.turn && "nb".includes(board[sq(s)]!.type)).length;
  const g = new Chess(c.fenAfter);
  const reply = play(g, c.reply[0]!);
  const chased = attackers(readBoard(g.fen()), sq(c.move.to), g.turn() === "w" ? "b" : "w").includes(sq(reply.to));
  if (undeveloped < 3 || !chased) return null;
  return say(`The queen comes out early, and ${c.replySan} attacks it${"nb".includes(reply.piece) ? " while developing" : ""}.`, [arrow(c.reply[0]!, "red")]);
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

function whyGood(c: Context): Explanation | null {
  const kept = winPercentFor(c.scoreAfter, c.color);
  if (c.move.captured && !c.move.isEnPassant() && c.playedNet !== null) {
    const gain = exchangeGain(readBoard(c.fenBefore), sq(c.move.to), c.turn);
    if (gain >= VALUE[c.move.captured] && c.playedNet >= VALUE[c.move.captured]) return say(`This wins the ${NAME[c.move.captured]} on ${c.move.to}.`);
  }
  if (kept >= 45) {
    const motif = findMotif(c.fenBefore, c.playedUci);
    if (motif) return say(`${cap(describe(motif, c.yours))}.`, motifArrows(motif, c.move.to));
  }
  if (c.move.isKingsideCastle() || c.move.isQueensideCastle()) return say("Castling brings the king to safety and the rook into play.");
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
