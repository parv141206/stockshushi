import { Chess } from "chess.js";
import { chesscomPgn } from "@/lib/chess/pgn-file";
import type { games } from "@/server/db/schema";

type Row = Pick<typeof games.$inferSelect, "source" | "pgn" | "white" | "black" | "whiteElo" | "blackElo" | "result" | "eco" | "playedAt">;

/** Games from chess.com or Lichess go out exactly as they came in. Our own, and bare move lists, get chess.com's tags. */
export function exportGame(g: Row): string {
  if (g.source !== "stockshushi" && /^\s*\[White "/m.test(g.pgn)) return `${g.pgn.trim()}\n`;
  const chess = new Chess();
  chess.loadPgn(g.pgn);
  const h = chess.getHeaders();
  const known = (s: string | null | undefined, fallback: string) => (s && !/^\?/.test(s) ? s : fallback);
  return chesscomPgn(chess, {
    event: known(h.Event, "Casual game"), site: g.source === "stockshushi" ? "StockShushi" : known(h.Site, "?"),
    white: g.white, black: g.black, whiteElo: g.whiteElo, blackElo: g.blackElo, result: g.result, reason: h.Termination, eco: g.eco, at: g.playedAt, timeControl: h.TimeControl,
  });
}
