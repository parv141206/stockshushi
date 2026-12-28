"use client";
import { keepPreviousData } from "@tanstack/react-query";
import { Compass } from "lucide-react";
import Link from "next/link";
import { BookRows } from "@/components/explorer/book-rows";
import { Spinner } from "@/components/ui";
import type { Color, GameReview } from "@/lib/chess/types";
import { api } from "@/lib/trpc";
import { moveNo } from "./format";

export interface Named { ply: number; eco: string; name: string }

/** The opening of the position on the board: its name, the plans for both sides, and what real players do here. */
export function OpeningPanel({ fen, moves, name, me, review, line, onLine, next, onPlay, onHover }: {
  fen: string; /** UCI moves that led here. */ moves: string[]; name: Named | null; me: Color; review: GameReview | null; line: { san: string }[];
  /** The board shows the game itself, not a side line. */
  onLine: boolean; next?: string; onPlay: (uci: string) => void; onHover: (uci: string | null) => void;
}) {
  const book = api.book.moves.useQuery({ fen }, { placeholderData: keepPreviousData, staleTime: Infinity });
  const ideas = api.book.ideas.useQuery({ name: name?.name ?? "" }, { enabled: !!name, placeholderData: keepPreviousData, staleTime: Infinity });
  const left = review && review.bookPly > 0 && review.bookPly < line.length ? review.bookPly + 1 : null;
  const plans = name ? [...(ideas.data ?? [])].sort((a) => (a.side === me ? -1 : 1)) : [];
  const h = "text-xs font-semibold text-ink3";
  return (
    <div className="p-3 text-sm flex flex-col gap-4">
      <div className="px-1">
        <p className="font-display font-black text-base leading-snug">{name?.name ?? (moves.length ? "No named opening yet" : "Starting position")}</p>
        <p className="mt-0.5 text-ink2">{name && <span className="font-semibold">{name.eco}. </span>}{left && onLine ? (moves.length >= left ? `The game left the book with ${moveNo(left)} ${line[left - 1]!.san}.` : `Still in the book. The game leaves it with ${moveNo(left)} ${line[left - 1]!.san}.`) : ""}</p>
      </div>
      <section>
        <div className="flex items-baseline justify-between px-1 mb-1"><h2 className={h}>What players near your level do here</h2><span className="text-xs text-ink3 tabular-nums">{book.data?.total ? `${book.data.total.toLocaleString("en-US")} games` : ""}</span></div>
        {book.isPending ? <Spinner label="Opening the book" />
          : book.isError ? <p className="px-1 text-ink2">The book did not open. {book.error.message}</p>
          : !book.data.total ? <p className="px-1 text-ink2">Hardly anyone gets here, so there are no numbers. The engine lines are the better guide now.</p>
          : <div className={book.isPlaceholderData ? "opacity-60" : undefined}><BookRows moves={book.data.moves.slice(0, 6)} played={next} onPlay={onPlay} onHover={onHover} /></div>}
      </section>
      {plans.map((p) => (
        <section key={p.slug} className="px-1">
          <h2 className={h}>{p.side === me ? "Your plans" : "Your opponent's plans"} ({p.side === "white" ? "White" : "Black"})</h2>
          <ul className="mt-1 grid gap-1.5 list-disc pl-4 marker:text-ink3">{p.plans.map((x) => <li key={x}>{x}</li>)}</ul>
          <Link href={`/openings/${p.slug}`} className="mt-1.5 inline-block font-semibold text-accent hover:underline">Course: {p.name}</Link>
        </section>
      ))}
      <Link href={`/explorer?moves=${moves.join(",")}`} className="px-1 flex items-center gap-1.5 font-semibold text-accent hover:underline"><Compass className="size-4" />Open in the Explorer</Link>
    </div>
  );
}
