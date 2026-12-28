import { Chess } from "chess.js";
import { epd } from "./score";
import type { Color, Course, CourseUnit } from "./types";

/** One ply of a line, ready for the board. */
export interface Step {
  uci: string;
  san: string;
  before: string;
  after: string;
  /** Position key before the move. */
  epd: string;
  note?: string;
  mine: boolean;
  /** My moves only: every UCI move the course accepts here, main move first. */
  accept: string[];
}
/** A line the trainer can run. */
export interface PlayLine {
  key: string;
  course: string;
  courseName: string;
  side: Color;
  unit: string;
  name: string;
  steps: Step[];
}
export interface TreeMove { uci: string; san: string; to: string; note?: string; lines: string[] }
export interface TreeNode {
  epd: string;
  mine: boolean;
  moves: TreeMove[];
  /** UCI moves of the first line that reached this position. */
  path: string[];
  /** Unit and line that introduced it. */
  unit: string;
  line: string;
}
export interface CourseTree { nodes: Map<string, TreeNode>; lines: PlayLine[] }
export interface CustomLine { id: number; name: string; moves: string[] }

/** Lines the user added live in one extra unit at the end of the road. */
export const MY_LINES = "my-lines";
export const customKey = (id: number) => `${MY_LINES}/${id}`;

const parseUci = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** UCI or SAN moves from the start position to steps. Throws on an illegal move. */
export function toSteps(moves: string[], side: Color, notes: Record<number, string> = {}): Step[] {
  const c = new Chess();
  return moves.map((m, i) => {
    const before = c.fen();
    const mv = c.move(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m) ? parseUci(m) : m);
    const mine = (mv.color === "w") === (side === "white");
    return { uci: mv.lan, san: mv.san, before, after: c.fen(), epd: epd(before), note: notes[i + 1], mine, accept: mine ? [mv.lan] : [] };
  });
}

/** Merge all lines of a course into one graph of positions; different move orders meet in the same node. */
export function buildTree(course: Pick<Course, "slug" | "name" | "side" | "units">, custom: CustomLine[] = []): CourseTree {
  const nodes = new Map<string, TreeNode>();
  const lines: PlayLine[] = [];
  const add = (key: string, unit: string, name: string, moves: string[], notes?: Record<number, string>) => {
    let steps: Step[];
    try {
      steps = toSteps(moves, course.side, notes);
    } catch (e) {
      throw new Error(`${course.slug} ${key}: ${(e as Error).message}`);
    }
    steps.forEach((s, i) => {
      let node = nodes.get(s.epd);
      if (!node) nodes.set(s.epd, (node = { epd: s.epd, mine: s.mine, moves: [], path: steps.slice(0, i).map((x) => x.uci), unit, line: key }));
      let move = node.moves.find((m) => m.uci === s.uci);
      if (!move) node.moves.push((move = { uci: s.uci, san: s.san, to: epd(s.after), lines: [] }));
      move.note ??= s.note;
      if (!move.lines.includes(key)) move.lines.push(key);
    });
    lines.push({ key, course: course.slug, courseName: course.name, side: course.side, unit, name, steps });
  };
  for (const u of course.units) for (const l of u.lines) add(`${u.id}/${l.id}`, u.id, l.name, l.moves.trim().split(/\s+/), l.notes);
  for (const l of custom) add(customKey(l.id), MY_LINES, l.name, l.moves);
  // Only now is the full set of accepted moves and shared notes known.
  for (const l of lines) for (const s of l.steps) {
    const node = nodes.get(s.epd)!;
    s.note ??= node.moves.find((m) => m.uci === s.uci)?.note;
    if (s.mine) s.accept = node.moves.map((m) => m.uci);
  }
  return { nodes, lines };
}

export const myNodes = (t: CourseTree) => [...t.nodes.values()].filter((n) => n.mine);

/** Course units plus the user's own branches, if there are any. */
export function allUnits(course: Course, custom: CustomLine[]): CourseUnit[] {
  if (!custom.length) return course.units;
  return [...course.units, {
    id: MY_LINES, title: "My branches", goal: "Replies you met in surprise mode and chose to keep.", type: "branch", section: "Your own lines",
    lines: custom.map((l) => ({ id: String(l.id), name: l.name, moves: "", notes: {} })),
  }];
}
