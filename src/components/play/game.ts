import { Chess, DEFAULT_POSITION, validateFen } from "chess.js";
import type { Color } from "@/lib/chess/types";

export const MIN_ELO = 800, MAX_ELO = 2000;
export const START = DEFAULT_POSITION;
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
  alert: { text: string } | null;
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
  const c = replay(g);
  const me = name || "You", bot = `Maia ${g.elo}`;
  const white = g.color === "white";
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join(".");
  const headers: Record<string, string> = {
    Event: g.label ? `Practice: ${g.label}` : "Practice game", Site: "StockShushi", Date: day, Round: "-",
    White: white ? me : bot, Black: white ? bot : me, Result: o.result, WhiteElo: String(white ? myElo : g.elo), BlackElo: String(white ? g.elo : myElo), Termination: o.reason,
  };
  for (const [k, v] of Object.entries(headers)) c.setHeader(k, v.replace(/["\\]/g, ""));
  if (g.startFen !== START) { c.setHeader("SetUp", "1"); c.setHeader("FEN", g.startFen); }
  return c.pgn();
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
