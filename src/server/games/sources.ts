import { TRPCError } from "@trpc/server";
import { fromChesscom, fromLichess, type ChesscomGame, type LichessGame, type NewGame } from "./pgn";

const HEADERS = { "User-Agent": "StockShushi/0.1 (open source chess trainer)" };

async function get(url: string, site: string, user: string, accept = "application/json"): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, { headers: { ...HEADERS, Accept: accept }, signal: AbortSignal.timeout(30_000), cache: "no-store" });
  } catch {
    throw new TRPCError({ code: "BAD_GATEWAY", message: `I could not reach ${site}. Check your internet and try again.` });
  }
  if (r.ok) return r;
  if (r.status === 404) throw new TRPCError({ code: "NOT_FOUND", message: `${site} does not know a player called "${user}". Is the name spelled right?` });
  if (r.status === 429) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `${site} asked us to slow down. Wait a minute, then sync again.` });
  throw new TRPCError({ code: "BAD_GATEWAY", message: `${site} had a hiccup (error ${r.status}). Try again in a bit.` });
}

/** Months are "YYYY/MM", which sorts correctly as text. */
export const monthOf = (t: number) => new Date(t).toISOString().slice(0, 7).replace("-", "/");

export interface Fetched { games: NewGame[]; /** Pass back as `before` to go further into the past; null = nothing older. */ cursor: string | null }

/** The newest `months` archives strictly before `before`. One request at a time, as chess.com asks. */
export async function fetchChesscom(user: string, months: number, before?: string): Promise<Fetched> {
  const name = user.trim().toLowerCase();
  const { archives = [] } = (await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`, "chess.com", user)).json()) as { archives?: string[] };
  const all = archives.map((a) => a.split("/").slice(-2).join("/")).filter((m) => /^\d{4}\/\d{2}$/.test(m)).sort().reverse();
  const open = before ? all.filter((m) => m < before) : all;
  const games: NewGame[] = [];
  for (const m of open.slice(0, months)) {
    const body = (await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/${m}`, "chess.com", user)).json()) as { games?: ChesscomGame[] };
    for (const g of body.games ?? []) { const row = fromChesscom(g, name); if (row) games.push(row); }
  }
  return { games, cursor: open.length > months ? open[months - 1]! : null };
}

const LICHESS_PAGE = 100;
export async function fetchLichess(user: string, before?: string): Promise<Fetched> {
  const q = new URLSearchParams({ max: String(LICHESS_PAGE), pgnInJson: "true", opening: "true", clocks: "true", ...(before && { until: before }) });
  const text = await (await get(`https://lichess.org/api/games/user/${encodeURIComponent(user.trim())}?${q}`, "Lichess", user, "application/x-ndjson")).text();
  const raw = text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as LichessGame);
  const oldest = Math.min(...raw.map((g) => g.createdAt));
  return { games: raw.map((g) => fromLichess(g, user)).filter((g) => g !== null), cursor: raw.length < LICHESS_PAGE ? null : String(oldest - 1) };
}
