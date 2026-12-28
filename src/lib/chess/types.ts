/** Shared contracts. Evaluations are ALWAYS from White's point of view unless a name says otherwise. */

export type Color = "white" | "black";

export interface Score {
  /** Centipawns, White's view. Null when `mate` is set. */
  cp: number | null;
  /** Moves to mate: positive = White mates, negative = Black mates. */
  mate: number | null;
}

export interface EngineLine extends Score {
  multipv: number;
  depth: number;
  /** UCI moves; pv[0] is the move itself. */
  pv: string[];
}

export interface EngineResult {
  fen: string;
  depth: number;
  /** Best first. Empty when the game is over in this position. */
  lines: EngineLine[];
}

export type MoveClass =
  | "book" | "brilliant" | "great" | "best" | "excellent" | "good"
  | "inaccuracy" | "mistake" | "miss" | "blunder" | "forced";

export interface MoveReview {
  /** 1-based; odd = White's move. */
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  color: Color;
  scoreBefore: Score;
  scoreAfter: Score;
  /** Win probability 0..100 lost by the mover (>= 0). */
  winLoss: number;
  accuracy: number;
  cls: MoveClass;
  bestUci: string | null;
  bestSan: string | null;
  /** Best line in SAN, up to 8 plies. */
  bestLine: string[];
  /** Other moves within 2 win% of the best, UCI. */
  accept: string[];
  phase: "opening" | "middlegame" | "endgame";
  /** Plain-English reason built from verified board facts, never free-form guesses. */
  explanation: string;
  /** Drawn on the board with the explanation. Missing in reviews saved before this existed. */
  arrows?: Arrow[];
}

export interface GameReview {
  depth: number;
  accuracy: { white: number; black: number };
  counts: { white: Partial<Record<MoveClass, number>>; black: Partial<Record<MoveClass, number>> };
  /** Last ply still in the opening book. */
  bookPly: number;
  moves: MoveReview[];
}

/* ---------- Opening courses (src/content/openings/<slug>.ts) ---------- */

export interface CourseLine {
  id: string;
  name: string;
  /** SAN from the start position, both sides, space separated, no move numbers: "d4 d5 Bf4 Nf6 e3". */
  moves: string;
  /** Notes keyed by 1-based ply: why this move, in friendly plain English. */
  notes: Record<number, string>;
}

export interface CourseUnit {
  id: string;
  title: string;
  /** One sentence shown on the path. */
  goal: string;
  /** learn = main ideas, branch = an opponent try, trap = tactical motif, boss = mixed test of the section */
  type: "learn" | "branch" | "trap" | "boss";
  section: string;
  lines: CourseLine[];
}

export interface Course {
  slug: string;
  name: string;
  /** The side the user plays. */
  side: Color;
  /** "vs" pairs: the course that teaches the other side of the same opening, if any. */
  mirror?: string;
  tagline: string;
  level: "starter" | "club" | "advanced";
  /** 1-5 */
  theoryLoad: number;
  sharpness: number;
  about: string;
  plans: string[];
  pawnStructure: string;
  /** Position to start middlegame practice from, as a line id. */
  tabiya: string;
  resources: { title: string; url: string }[];
  units: CourseUnit[];
}

/** Without `to` it is a ring around the square. */
export interface Arrow { from: string; to?: string; color?: "green" | "red" | "blue" | "yellow" }
/** A sentence or two, and the arrows that show the same thing on the position after the move. */
export interface Explanation { text: string; arrows: Arrow[] }
