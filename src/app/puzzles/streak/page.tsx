import type { Metadata } from "next";
import { PuzzlePage } from "@/components/puzzles/puzzle-page";

export const metadata: Metadata = { title: "Puzzle streak" };
export default function P() {
  return <PuzzlePage streak />;
}
