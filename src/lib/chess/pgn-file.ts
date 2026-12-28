import { Chess, DEFAULT_POSITION } from "chess.js";

export interface PgnInfo {
  event: string; site: string; white: string; black: string; whiteElo?: number | null; blackElo?: number | null;
  result: string; /** How it ended, e.g. "Checkmate". */ reason?: string | null; eco?: string | null; at: number; timeControl?: string | null;
}

const two = (n: number) => String(n).padStart(2, "0");
const safe = (s: string) => s.replace(/["\\\n\r]/g, "");

/** chess.com's wording: "Parv won by checkmate", "Game drawn by stalemate". */
export function termination(i: Pick<PgnInfo, "white" | "black" | "result" | "reason">): string {
  const r = i.reason?.trim() ?? "";
  if (/ won |^game drawn/i.test(r)) return r;
  const how = ({ "not enough pieces to mate": "insufficient material", "the same position three times": "repetition", "fifty moves without a capture or pawn move": "50-move rule" } as Record<string, string>)[r.toLowerCase()] ?? r.toLowerCase();
  if (i.result === "1/2-1/2") return `Game drawn${how ? ` by ${how}` : ""}`;
  if (i.result === "1-0" || i.result === "0-1") return `${i.result === "1-0" ? i.white : i.black} won${how ? ` by ${how}` : ""}`;
  return "Game unfinished";
}

/** The same tags in the same order as a chess.com download, moves on one line. Comments and clocks in `game` are kept. */
export function chesscomPgn(game: Chess, i: PgnInfo): string {
  const d = new Date(i.at);
  const date = `${d.getUTCFullYear()}.${two(d.getUTCMonth() + 1)}.${two(d.getUTCDate())}`;
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
  const start = game.getHeaders().FEN ?? game.history({ verbose: true })[0]?.before ?? DEFAULT_POSITION;
  const tags: [string, string | number | null | undefined][] = [
    ["Event", i.event], ["Site", i.site], ["Date", date], ["Round", "-"], ["White", i.white], ["Black", i.black], ["Result", i.result],
    ...(start !== DEFAULT_POSITION ? [["SetUp", "1"], ["FEN", start]] as [string, string][] : []),
    ["CurrentPosition", game.fen()], ["Timezone", "UTC"], ["ECO", i.eco], ["UTCDate", date], ["UTCTime", time],
    ["WhiteElo", i.whiteElo], ["BlackElo", i.blackElo], ["TimeControl", i.timeControl || "-"], ["Termination", termination(i)],
  ];
  const moves = game.pgn({ newline: "\n" }).split("\n").filter((l) => !/^\[\w+ "/.test(l)).join(" ").trim()
    .replace(/\s*(1-0|0-1|1\/2-1\/2|\*)$/, "");
  return `${tags.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => `[${k} "${safe(String(v))}"]`).join("\n")}\n\n${moves} ${i.result}\n`;
}
