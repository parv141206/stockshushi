import type { Metadata } from "next";
import { PlayPage } from "@/components/play/play-page";
export const metadata: Metadata = { title: "Play" };
export default async function P({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? q[k] : undefined);
  return <PlayPage fen={one("fen")} color={one("color")} label={one("label")} />;
}
