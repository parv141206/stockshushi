import { Chess, DEFAULT_POSITION, validateFen } from "chess.js";
import { chesscomPgn } from "@/lib/chess/pgn-file";
import type { Arrow, Color } from "@/lib/chess/types";

export const MIN_ELO = 400, MAX_ELO = 2000;
export const START = DEFAULT_POSITION;
/** The opponent is always our host. The Maia network picks the moves. */
export const BOT = "Shushi";
const KEY = "stockshushi.play";

/** The whole state of a game in progress. It is kept in localStorage, so a reload changes nothing. */
export interface GameState {
  id: string;
  startFen: string;
  label: string;
  color: Color;
  elo: number;
  coach: boolean;
  /** UCI */
  moves: string[];
  resigned: boolean;
  /** Number of plies the coach has already looked at or been told to let go. */
  checked: number;
  alert: { text: string; arrows?: Arrow[] } | null;
  savedId: string | null;
}

/** Why a position cannot be played from, or null if it can. */
export function fenProblem(fen: string): string | null {
  if (!validateFen(fen).ok) return "That position is not valid.";
  return new Chess(fen).isGameOver() ? "The game is already over in that position." : null;
}

export function newGame(o: Pick<GameState, "startFen" | "label" | "color" | "elo" | "coach">): GameState {
  return { ...o, id: crypto.randomUUID(), moves: [], resigned: false, checked: 0, alert: null, savedId: null };
}

export function replay(g: Pick<GameState, "startFen" | "moves">): Chess {
  const c = new Chess(g.startFen);
  for (const m of g.moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return c;
}

export const turnOf = (c: Chess): Color => (c.turn() === "w" ? "white" : "black");
export const otherSide = (c: Color): Color => (c === "white" ? "black" : "white");

export interface Outcome { result: "1-0" | "0-1" | "1/2-1/2"; mine: "win" | "loss" | "draw"; reason: string }

export function outcome(g: GameState, c: Chess): Outcome | null {
  const won = (side: Color, reason: string): Outcome => ({ result: side === "white" ? "1-0" : "0-1", mine: side === g.color ? "win" : "loss", reason });
  if (c.isCheckmate()) return won(otherSide(turnOf(c)), "Checkmate");
  if (g.resigned) return won(otherSide(g.color), "Resignation");
  if (!c.isGameOver()) return null;
  const reason = c.isStalemate() ? "Stalemate" : c.isInsufficientMaterial() ? "Not enough pieces to mate" : c.isThreefoldRepetition() ? "The same position three times" : "Fifty moves without a capture or pawn move";
  return { result: "1/2-1/2", mine: "draw", reason };
}

/** Undo back to my previous turn. */
export function takeback(g: GameState): GameState {
  const mineNow = turnOf(replay(g)) === g.color;
  const moves = g.moves.slice(0, -(mineNow ? 2 : 1));
  return { ...g, moves, resigned: false, alert: null, checked: Math.min(g.checked, moves.length) };
}
/** At least one move of mine is on the board. */
export const canTakeback = (g: GameState) => g.moves.length >= (turnOf(replay(g)) === g.color ? 2 : 1);

export function toPgn(g: GameState, o: Outcome, name: string, myElo: number, date = new Date()): string {
  const me = name || "You", white = g.color === "white";
  return chesscomPgn(replay(g), {
    event: g.label ? `Practice: ${g.label}` : "Casual game", site: "StockShushi", white: white ? me : BOT, black: white ? BOT : me,
    whiteElo: white ? myElo : g.elo, blackElo: white ? g.elo : myElo, result: o.result, reason: o.reason, at: date.getTime(),
  });
}

export function loadGame(): GameState | null {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? "null") as GameState | null;
    if (!g) return null;
    replay(g); // throws if the stored game is damaged
    return g;
  } catch {
    localStorage.removeItem(KEY);
    return null;
  }
}
export const storeGame = (g: GameState | null) => (g ? localStorage.setItem(KEY, JSON.stringify(g)) : localStorage.removeItem(KEY));
