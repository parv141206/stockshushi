import type { Metadata } from "next";
import { PuzzlePage } from "@/components/puzzles/puzzle-page";

export const metadata: Metadata = { title: "Puzzles" };
export default async function P({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  return <PuzzlePage theme={(await searchParams).theme} />;
}
