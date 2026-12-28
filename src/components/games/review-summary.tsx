"use client";
import { BookOpen } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Color, GameReview, MoveClass, MoveReview } from "@/lib/chess/types";
import { api } from "@/lib/trpc";
import { ClassBadge, CLASSES } from "./class-badge";
import { moveNo } from "./format";

interface Props {
  game: { id: string; myColor: Color; review: GameReview | null };
  moves: MoveReview[];
  line: { san: string }[];
  ply: number;
  onPick: (ply: number) => void;
}
const PHASES = [["opening", "Opening"], ["middlegame", "Middlegame"], ["endgame", "Endgame"]] as const;

export function ReviewSummary({ game, moves, line, ply, onPick }: Props) {
  const me = game.myColor, them: Color = me === "white" ? "black" : "white";
  const of = (c: Color, k: MoveClass) => moves.filter((m) => m.color === c && m.cls === k);
  const next = (list: MoveReview[]) => onPick((list.find((m) => m.ply > ply) ?? list[0]!).ply);
  const count = (c: Color, k: MoveClass, label: string) => {
    const list = of(c, k);
    return list.length
      ? <button type="button" onClick={() => next(list)} aria-label={`${list.length} ${label}, ${c === me ? "you" : "opponent"}. Go to the next one`} className="h-7 min-w-9 px-2 rounded-lg font-bold tabular-nums hover:bg-accent-soft">{list.length}</button>
      : <span className="h-7 min-w-9 grid place-items-center text-ink3 tabular-nums">0</span>;
  };
  const phase = (c: Color, p: MoveReview["phase"]): ReactNode => {
    const list = moves.filter((m) => m.color === c && m.phase === p);
    return list.length ? `${Math.round(list.reduce((n, m) => n + m.accuracy, 0) / list.length)}%` : <span className="text-ink3">none</span>;
  };
  const row = "grid grid-cols-[1fr_4.5rem_4.5rem] items-center justify-items-center";
  return (
    <div className="p-3 text-sm">
      <OpeningNote game={game} line={line} onPick={onPick} />
      <div className={`${row} h-7 text-xs font-semibold text-ink2`}><span className="justify-self-start px-1">Accuracy</span><span>You</span><span>Opponent</span></div>
      <div className={`${row} h-9 font-display font-black text-lg tabular-nums`}><span className="justify-self-start px-1 font-sans text-sm font-semibold">Whole game</span>{[me, them].map((c) => <span key={c}>{game.review ? `${Math.round(game.review.accuracy[c])}%` : "..."}</span>)}</div>
      {PHASES.map(([k, label]) => <div key={k} className={`${row} h-7 tabular-nums`}><span className="justify-self-start px-1 text-ink2">{label}</span><span>{phase(me, k)}</span><span>{phase(them, k)}</span></div>)}
      <div className="h-px bg-line my-2" />
      {CLASSES.filter((c) => moves.some((m) => m.cls === c.key)).map((c) => <div key={c.key} className={`${row} h-8`}><span className="justify-self-start px-1 flex items-center gap-2"><ClassBadge cls={c.key} />{c.label}</span>{count(me, c.key, c.label)}{count(them, c.key, c.label)}</div>)}
    </div>
  );
}

/** Course check first; without a course that fits, who left the opening book. */
function OpeningNote({ game, line, onPick }: Pick<Props, "game" | "line" | "onPick">) {
  const { data, isPending } = api.games.openingCheck.useQuery({ id: game.id }, { staleTime: 60_000 });
  if (isPending) return null;
  let text: ReactNode = null;
  let ply = 0;
  if (data) {
    ply = data.ply;
    const no = Math.ceil(ply / 2), name = data.course.name;
    const more = data.expected.length > 1 ? ` (or ${data.expected.slice(1, 3).join(", ")})` : "";
    text = data.left === "me" ? <>You left your {name} course on move {no}: you played <b>{data.played}</b>, the course plays <b>{data.expected[0]}</b>{more}.</>
      : data.left === "opponent" ? <>You followed your {name} course until your opponent left it on move {no} with <b>{data.played}</b>.</>
      : <>You followed your {name} course to the end of the line, move {no}. Well remembered.</>;
  } else if (game.review) {
    ply = game.review.bookPly + 1;
    const m = game.review.moves[ply - 1];
    if (game.review.bookPly === 0) return null;
    text = m ? <>{m.color === game.myColor ? "You" : "Your opponent"} left the opening book first, with <b>{moveNo(ply)} {line[ply - 1]?.san}</b>.</> : <>The whole game stayed in the opening book.</>;
  }
  if (!text) return null;
  return (
    <div className="mb-3 flex gap-3 rounded-2xl bg-accent-soft p-3">
      <BookOpen className="size-5 shrink-0 text-accent" />
      <div><p>{text}</p>
        <p className="mt-1 flex gap-4 font-semibold text-accent">
          <button type="button" className="hover:underline" onClick={() => onPick(Math.min(ply, line.length))}>See the move</button>
          {data && <Link className="hover:underline" href={`/openings/${data.course.slug}/${data.unit}`}>Practise this unit</Link>}
        </p>
      </div>
    </div>
  );
}
