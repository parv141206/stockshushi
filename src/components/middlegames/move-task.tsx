"use client";
import { ArrowRight, Eye } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, Spinner } from "@/components/ui";
import { sideToMove } from "@/lib/chess/classify";

import type { Color } from "@/lib/chess/types";
import { analyse } from "@/lib/engine";
import { play, playMove } from "@/lib/sound";
import { useSettings } from "@/lib/use-settings";
import { judgeMove, type Verdict } from "./judge";
import { Chess } from "chess.js";

export interface Idea { best: string[]; why: string; arrows: Arrow[] }

/**
 * Find a good move here. Stockfish judges every try. Remount it (key) for a new position.
 * `idea` is the move a lesson wants to show; other good moves count too, but the lesson then points at its own.
 */
export function MoveTask({ fen, side, lastMove, idea, heading, busy, nextLabel, onFirstTry, onNext }: {
  fen: string; side: Color; lastMove?: string | null; idea?: Idea; heading: ReactNode; busy?: string; nextLabel: string;
  onFirstTry: (good: boolean) => void; onNext: (fenAfter: string, uci: string) => void;
}) {
  const depth = useSettings((s) => s.engineDepth);
  const [played, setPlayed] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState("");
  const tried = useRef(false);
  const judging = useRef<AbortController | null>(null);
  const ready = !busy && sideToMove(fen) === side;

  // Think ahead while the user does.
  useEffect(() => {
    if (!ready) return;
    const c = new AbortController();
    void analyse(fen, { depth, movetimeMs: 3000, multiPv: 3, signal: c.signal }).catch(() => undefined);
    return () => { c.abort(); judging.current?.abort(); };
  }, [fen, ready, depth]);

  const after = (uci: string) => { const c = new Chess(fen); const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return { fen: c.fen(), san: m.san }; };
  const ideaUci = idea && new Chess(fen).move(idea.best[0]!).lan;
  const solved = !!verdict?.good || shown;

  const attempt = async (uci: string) => {
    if (played) return;
    setError(""); setVerdict(null); setPlayed(uci);
    const { san } = after(uci);
    playMove(san);
    const c = (judging.current = new AbortController());
    try {
      const featured = idea?.best.includes(san);
      const v = await judgeMove(fen, uci, { depth, signal: c.signal });
      if (c.signal.aborted) return;
      const good = v.good || !!featured;
      setVerdict({ ...v, good });
      play(good ? "confirmation" : "error");
      if (!tried.current) { tried.current = true; onFirstTry(good); }
    } catch (e) {
      if (c.signal.aborted) return;
      setPlayed(null);
      setError((e as Error).message);
    }
  };
  const again = () => { setPlayed(null); setVerdict(null); };
  const show = () => { setShown(true); setPlayed(ideaUci ?? verdict!.bestUci); };
  const next = () => { if (solved && played) onNext(after(played).fen, played); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || (e.target as HTMLElement).closest("button, a, input")) return;
      if (!verdict && !shown) return;
      e.preventDefault();
      if (solved) next(); else again();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const also = verdict?.also.filter((m) => !played || m !== after(played).san).slice(0, 2).join(", ");
  const isIdea = !!played && (played === ideaUci || !!idea?.best.includes(after(played).san));
  const arrows: Arrow[] = !solved ? (played && verdict ? verdict.arrows : []) : idea && isIdea ? idea.arrows : idea && ideaUci ? [{ from: ideaUci.slice(0, 2), to: ideaUci.slice(2, 4), color: "blue" }] : [];
  return (
    <div className="h-full min-h-0 mx-auto max-w-[1280px] px-6 py-5 flex justify-center gap-7 items-center">
      <Board className="w-[min(calc(100vh-60px),calc(100vw-690px),760px)] shrink-0" fen={played ? after(played).fen : fen} orientation={side} movable={ready && !played ? side : "none"} lastMove={played ?? lastMove} arrows={arrows}
        marks={played && verdict ? { [played.slice(2, 4)]: verdict.good || shown ? "good" : "bad" } : undefined} onMove={(u) => void attempt(u)} />
      <div className="w-[360px] shrink-0 flex flex-col gap-4 max-h-full overflow-y-auto py-1">
        {heading}
        {busy ? <p className="flex items-center gap-3 text-ink2"><Spinner />{busy}</p>
          : error ? <ShushiSays mood="sad" size={60}>The engine stopped, so I cannot judge that move. {error}</ShushiSays>
          : played && !verdict ? <p className="flex items-center gap-3 text-ink2"><Spinner label="Judging" />Checking {after(played).san} with Stockfish...</p>
          : solved && verdict ? (
            <>
              <ShushiSays mood={shown ? "think" : "cheer"} size={66}>
                {shown ? <><b>{after(played!).san}</b> {idea ? idea.why : `is what Stockfish plays here.${also ? ` Also fine: ${also}.` : ""}`}</>
                  : idea && !isIdea ? <><b>{after(played!).san} is good too.</b> {verdict.text} The idea to remember here is <b>{idea.best[0]}</b>. {idea.why}</>
                  : <><b>{after(played!).san}. Yes!</b> {idea ? idea.why : verdict.text}{!idea && also && <span className="block mt-1 text-sm text-ink2">Also good: {also}</span>}</>}
              </ShushiSays>
              <Button size="lg" onClick={next}>{nextLabel}<ArrowRight className="size-5" /></Button>
            </>
          ) : verdict ? (
            <>
              <ShushiSays mood="sad" size={66}><b>Not {after(played!).san}.</b> {verdict.text}</ShushiSays>
              <div className="flex gap-2"><Button className="flex-1" onClick={again}>Try again</Button><Button variant="secondary" onClick={show}><Eye className="size-4" />Show me</Button></div>
            </>
          ) : <p className="font-display font-extrabold text-ink2">{side === "white" ? "White" : "Black"} to move. Play it on the board.</p>}
      </div>
    </div>
  );
}
