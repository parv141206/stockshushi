"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui";
import { loadGame, storeGame, type GameState } from "./game";
import { PlayGame } from "./play-game";
import { PlaySetup } from "./play-setup";

export function PlayPage({ fen, color, label }: { fen?: string; color?: string; label?: string }) {
  const router = useRouter();
  const [game, setGame] = useState<GameState | null>();
  // A link to a new position beats the stored game, but the user can still go back to it from the setup screen.
  const [setup, setSetup] = useState(!!fen);
  useEffect(() => setGame(loadGame()), []);
  useEffect(() => { if (fen) setSetup(true); }, [fen]);
  useEffect(() => { if (game !== undefined) storeGame(game); }, [game]);

  if (game === undefined) return <div className="h-full grid place-items-center"><Spinner /></div>;
  const open = (g: GameState) => { setGame(g); setSetup(false); if (fen) router.replace("/play"); };
  if (!game || setup) return <PlaySetup key={fen} fen={fen} color={color === "black" ? "black" : color === "white" ? "white" : undefined} label={label} unfinished={game && !game.savedId ? game : null} onStart={open} />;
  return <PlayGame key={game.id} game={game} update={(f) => setGame((g) => (g ? f(g) : g))} onRematch={open} onNew={() => { setGame(null); setSetup(false); }} />;
}
