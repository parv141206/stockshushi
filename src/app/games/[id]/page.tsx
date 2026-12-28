import type { Metadata } from "next";
import { GamePage } from "@/components/games/game-page";

export const metadata: Metadata = { title: "Game review" };
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ply?: string }> }) {
  const { id } = await params;
  const { ply } = await searchParams;
  return <GamePage key={`${id}/${ply ?? ""}`} id={decodeURIComponent(id)} startPly={ply === undefined ? null : Math.max(0, Number(ply) || 0)} />;
}
