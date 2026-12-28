export async function humanMove(_fen: string, _o: { elo: number; oppElo?: number; signal?: AbortSignal }): Promise<{ uci: string; source: "maia" | "stockfish" }> { throw new Error("not built yet"); }
export async function humanPolicy(_fen: string, _o: { elo: number; oppElo?: number }): Promise<{ uci: string; p: number }[]> { throw new Error("not built yet"); }
