import type { Metadata } from "next";
import { Explorer } from "@/components/explorer/explorer";

export const metadata: Metadata = { title: "Explorer" };
export default async function P({ searchParams }: { searchParams: Promise<{ moves?: string; fen?: string }> }) {
  const { moves, fen } = await searchParams;
  return <Explorer key={`${fen}|${moves}`} moves={moves?.split(",").filter(Boolean) ?? []} fen={fen} />;
}
