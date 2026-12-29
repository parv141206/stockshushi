"use client";
import { Flag, FlipVertical2, Gauge, Lightbulb, Plus, Undo2 } from "lucide-react";
import confetti from "canvas-confetti";
import { useEffect, useMemo, useRef, useState } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { EvalBar } from "@/components/board/eval-bar";
import { legalPremove, withPremoves } from "@/components/board/premove";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, buttonClass, Card, LinkButton, Segmented } from "@/components/ui";
import { cn } from "@/lib/cn";
import { resultScore, winLoss } from "@/lib/chess/classify";
import { explainBadMove } from "@/lib/chess/explain";
import { material, pvToSan } from "@/lib/chess/tactics";
import { analyse, humanMove } from "@/lib/engine";
import { play as playSound, playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import type { EngineResult, Score } from "@/lib/chess/types";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import { BOT, canTakeback, newGame, otherSide, outcome, replay, takeback, toPgn, turnOf, type GameState } from "./game";

/** Win% lost before the coach speaks up. */
const BLUNDER = 10;
const COACH_SEARCH = { depth: 14, movetimeMs: 1500 };
const REASON_END = { win: "You won!", loss: "You lost this one", draw: "A draw" };

export function PlayGame({ game: g, update, onRematch, onNew }: { game: GameState; update: (f: (g: GameState) => GameState) => void; onRematch: (g: GameState) => void; onNew: () => void }) {
  const { name, elo: myElo, playEvalBar } = useSettings();
  const saveSettings = useSaveSettings();
  const utils = api.useUtils();
  const [flip, setFlip] = useState(false);
  const [hint, setHint] = useState<Arrow[]>([]);
  const [hinting, setHinting] = useState(false);
  const [status, setStatus] = useState<"idle" | "coach" | "maia">("idle");
  const [failed, setFailed] = useState("");
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState(!g.savedId);
  /** Moves queued while Shushi thinks. */
  const [queue, setQueue] = useState<string[]>([]);
  const [askResign, setAskResign] = useState(false);
  /** Ply being looked at; null = the live position. */
  const [view, setView] = useState<number | null>(null);

  const chess = useMemo(() => replay(g), [g.startFen, g.moves]); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useMemo(() => chess.history({ verbose: true }), [chess]);
  const fen = chess.fen();
  const end = useMemo(() => outcome(g, chess), [g, chess]);
  const myTurn = !end && turnOf(chess) === g.color;
  const n = g.moves.length;

  const sanOf = (uci: string) => pvToSan(fen, [uci])[0] ?? "";
  const push = (uci: string, san: string) => {
    playMove(san);
    setHint([]); setView(null);
    update((x) => ({ ...x, moves: [...x.moves, uci], alert: null }));
  };

  // My turn with moves waiting: play the first if it is legal now, otherwise drop them all.
  useEffect(() => {
    if (!queue.length) return;
    if (end || g.alert) return setQueue([]);
    if (!myTurn) return;
    const t = setTimeout(() => {
      const uci = legalPremove(fen, queue[0]!);
      setQueue(uci ? queue.slice(1) : []);
      if (uci) push(uci, sanOf(uci));
    }, 120);
    return () => clearTimeout(t);
  }, [queue, myTurn, fen, end, g.alert]); // eslint-disable-line react-hooks/exhaustive-deps

  // After my move: the coach looks first (if on), then Maia answers.
  useEffect(() => {
    if (end || myTurn || g.alert) return;
    const ctrl = new AbortController();
    const { signal } = ctrl;
    void (async () => {
      try {
        const last = history.at(-1);
        if (g.coach && last && g.checked < n) {
          setStatus("coach");
          const before = await analyse(last.before, { ...COACH_SEARCH, signal });
          const after = await analyse(last.after, { ...COACH_SEARCH, signal });
          if (signal.aborted) return;
          const uci = g.moves.at(-1)!;
          if (winLoss({ fenBefore: last.before, playedUci: uci, before, scoreAfter: resultScore(after) }) > BLUNDER) {
            playSound("error");
            update((x) => ({ ...x, checked: n, alert: explainBadMove(last.before, uci, before, after) }));
            return;
          }
          update((x) => ({ ...x, checked: n }));
          return; // this effect runs again with `checked` up to date
        }
        setStatus("maia");
        // People need a moment. Longer in busy positions, short when there is only one move.
        const options = chess.moves().length;
        const pause = options === 1 ? 350 : 500 + Math.random() * Math.min(1400, options * 40);
        const [reply] = await Promise.all([humanMove(fen, { elo: g.elo, oppElo: myElo, signal }), new Promise((r) => setTimeout(r, pause))]);
        if (signal.aborted) return;
        setStatus("idle");
        push(reply.uci, sanOf(reply.uci));
      } catch (e) {
        if (!signal.aborted) { setStatus("idle"); setFailed((e as Error).message); }
      }
    })();
    return () => { ctrl.abort(); setStatus("idle"); };
    // Everything else read here is derived from these.
  }, [g.moves, g.checked, g.alert, g.coach, end === null, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // Look at the position while I think, so the coach can answer at once.
  useEffect(() => {
    if (!myTurn || !g.coach) return;
    const ctrl = new AbortController();
    void analyse(fen, { ...COACH_SEARCH, signal: ctrl.signal }).catch(() => undefined);
    return () => ctrl.abort();
  }, [fen, myTurn, g.coach]);

  // Save once when the game is over. A game without a move from both sides is not worth keeping.
  const save = api.games.save.useMutation({
    onSuccess: ({ id }) => { update((x) => ({ ...x, savedId: id })); void utils.progress.invalidate(); void utils.games.invalidate(); },
  });
  const saving = useRef(false);
  const worthSaving = n >= 2;
  const store = () => { saving.current = true; save.mutate({ pgn: toPgn(g, end!, name, myElo), myColor: g.color, speed: "casual", source: "stockshushi" }); };
  useEffect(() => {
    if (!end || g.savedId || saving.current) return;
    playSound(end.mine === "win" ? "victory" : end.mine === "loss" ? "defeat" : "draw");
    if (end.mine === "win" && !matchMedia("(prefers-reduced-motion: reduce)").matches) void confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
    if (worthSaving) store();
  }, [end, g.savedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = view ?? n;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowLeft") setView(Math.max(0, at - 1));
      if (e.key === "ArrowRight") setView(at + 1 >= n ? null : at + 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [at, n]);

  const back = () => { setHint([]); setQueue([]); setView(null); setFailed(""); update(takeback); };
  const askHint = async () => {
    setHinting(true);
    try {
      const best = (await analyse(fen, COACH_SEARCH)).lines[0]?.pv[0];
      // First press points at the piece, second press shows the move.
      if (best) setHint((h) => [h.length ? { from: best.slice(0, 2), to: best.slice(2, 4), color: "blue" } : { from: best.slice(0, 2), color: "blue" }]);
    } catch (e) { setFailed((e as Error).message); } finally { setHinting(false); }
  };

  const facing = flip ? otherSide(g.color) : g.color;
  const shownFen = at === 0 ? g.startFen : history[at - 1]!.after;
  // The same short search as the coach and the hint, so they share answers and never wait long for each other. The coach goes first.
  const [score, setScore] = useState<Score | null>(null);
  const coachBusy = status === "coach";
  useEffect(() => {
    if (!playEvalBar || coachBusy) return;
    const ctrl = new AbortController();
    const show = (r: EngineResult) => { if (!ctrl.signal.aborted) setScore(resultScore(r)); };
    // The first few depths jump around, so the bar keeps the last score until then.
    analyse(shownFen, { ...COACH_SEARCH, signal: ctrl.signal, onUpdate: (r) => r.depth >= 8 && show(r) }).then(show).catch(() => undefined);
    return () => ctrl.abort();
  }, [playEvalBar, shownFen, coachBusy]);
  const edge = material(shownFen, g.color === "white" ? "w" : "b");
  const strip = (mine: boolean) => {
    const lead = mine ? edge : -edge;
    const active = !end && (mine ? myTurn : !myTurn);
    return (
      <div className="h-9 flex items-center gap-2.5 text-sm">
        <span className={cn("size-3 rounded-full transition-colors", active ? "bg-accent" : "bg-line")} />
        <span className="font-display font-extrabold text-base">{mine ? name || "You" : BOT}</span>
        <span className="text-ink2 tabular-nums">{mine ? myElo : g.elo}</span>
        {lead > 0 && <span className="font-bold text-ink2">+{lead}</span>}
        {!mine && status === "maia" && <span className="ml-auto text-ink2 animate-pulse">thinking...</span>}
        {mine && status === "coach" && <span className="ml-auto text-ink2 animate-pulse">coach is checking...</span>}
      </div>
    );
  };
  const live = view === null;
  const canQueue = live && !end && !g.alert && (!myTurn || queue.length > 0);
  const marks: Record<string, "bad" | "pre"> = {};
  if (live) for (const u of queue) { marks[u.slice(0, 2)] = "pre"; marks[u.slice(2, 4)] = "pre"; }
  if (g.alert && live) marks[g.moves.at(-1)!.slice(2, 4)] = "bad";
  const first = g.startFen.split(" ")[1] === "b" ? 1 : 0;
  const number = Number(g.startFen.split(" ")[5] ?? 1);
  const rows = Array.from({ length: Math.ceil((n + first) / 2) }, (_, r) => ({ no: number + r, plies: [r * 2 - first, r * 2 + 1 - first] }));

  return (
    <div className="h-full min-h-0 mx-auto max-w-[1280px] px-6 py-4 flex justify-center gap-7">
      <div className="w-[min(calc(100vh-108px),calc(100vw-660px))] shrink-0 flex flex-col justify-center">
        {strip(facing !== g.color)}
        {/* A right click takes the queued moves back, before it can draw anything. */}
        <div className="flex gap-2" onMouseDownCapture={(e) => { if (e.button === 2 && queue.length) { e.preventDefault(); e.stopPropagation(); setQueue([]); } }}>
        {playEvalBar && <EvalBar score={score} orientation={facing} />}
        <Board className="flex-1 min-w-0" fen={live ? withPremoves(shownFen, queue) : shownFen} orientation={facing} movable={live && (myTurn || canQueue) ? g.color : "none"} premove={canQueue ? g.color : undefined} lastMove={at ? g.moves[at - 1] : null} arrows={view !== null ? [] : g.alert ? (g.alert.arrows ?? []) : hint}
          marks={marks}
          onMove={(uci) => (canQueue ? setQueue((q) => [...q, uci]) : push(uci, sanOf(uci)))} />
        </div>
        {strip(facing === g.color)}
      </div>

      <div className="w-[340px] shrink-0 flex flex-col gap-3 min-h-0 py-2">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-black truncate">{g.label || "Casual game"}</h1>
          {!end && <div className="ml-auto flex items-center gap-2 text-sm font-semibold text-ink2">Coach<Segmented label="Coach" value={g.coach ? "on" : "off"} onChange={(v) => update((x) => ({ ...x, coach: v === "on", checked: x.moves.length }))} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} /></div>}
        </div>

        {g.alert && !end && (
          <div role="alert" className="flex flex-col gap-2.5">
            <ShushiSays mood="wow" size={62}><b>Careful with {history.at(-1)?.san}.</b> {g.alert.text}</ShushiSays>
            <div className="flex gap-2"><Button className="flex-1" onClick={back}><Undo2 className="size-4" />Take it back</Button><Button variant="secondary" onClick={() => update((x) => ({ ...x, alert: null }))}>Play on</Button></div>
          </div>
        )}
        {failed && !end && <div role="alert" className="rounded-2xl bg-bad-soft text-bad p-3 text-sm">The engine stopped. {failed}<Button size="sm" variant="secondary" className="mt-2" onClick={() => { setFailed(""); setRetry((r) => r + 1); }}>Try again</Button></div>}

        <Card className="flex-1 min-h-0 overflow-y-auto p-3">
          {n === 0 ? <p className="p-2 text-ink2">{myTurn ? "Your move. Good luck!" : "Shushi starts."}</p> : (
            <ol aria-label="Moves" className="grid grid-cols-[2.25rem_1fr_1fr] gap-y-0.5 text-sm tabular-nums">
              {rows.map((r) => (
                <li key={r.no} className="contents">
                  <span className="text-ink3 self-center text-right pr-2">{r.no}</span>
                  {r.plies.map((p) => p < 0 ? <span key={p} className="px-2 text-ink3">...</span> : p >= n ? <span key={p} /> : (
                    <button key={p} type="button" ref={p === n - 1 ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined} onClick={() => setView(p === n - 1 ? null : p + 1)}
                      className={cn("h-7 rounded-lg px-2 text-left font-semibold hover:bg-bg", at === p + 1 && "bg-accent-soft")}>{history[p]!.san}</button>
                  ))}
                </li>
              ))}
            </ol>
          )}
        </Card>
        {view !== null && <Button variant="secondary" size="sm" onClick={() => setView(null)}>Back to the game</Button>}

        {end ? (
          <Card className="flex flex-col gap-3 p-4">
            <div><div className="font-display font-black text-lg">{REASON_END[end.mine]}</div><div className="text-sm text-ink2">{end.reason}</div></div>
            <div className="flex gap-2">{g.savedId ? <LinkButton className="flex-1" href={`/games/${g.savedId}`}>Review this game</LinkButton> : null}<Button variant="secondary" className="flex-1" onClick={onNew}><Plus className="size-4" />New game</Button></div>
          </Card>
        ) : askResign ? (
          <div className="flex items-center gap-2"><span className="flex-1 font-semibold">Give up this game?</span><Button variant="secondary" size="sm" onClick={() => setAskResign(false)}>No</Button><Button variant="bad" size="sm" onClick={() => { setAskResign(false); update((x) => ({ ...x, resigned: true, alert: null })); }}>Resign</Button></div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {([
              ["Hint", Lightbulb, () => void askHint(), !myTurn || hinting || view !== null],
              ["Undo", Undo2, back, !canTakeback(g)],
              ["Flip", FlipVertical2, () => setFlip((f) => !f), false],
              ["Eval", Gauge, () => saveSettings({ playEvalBar: !playEvalBar }), false],
              ["Resign", Flag, () => setAskResign(true), false],
            ] as const).map(([label, Icon, act, off]) => (
              <button key={label} type="button" aria-pressed={label === "Eval" ? playEvalBar : undefined} title={label === "Eval" ? "Show who is winning next to the board" : undefined} disabled={off} onClick={act} className={buttonClass("secondary", "md", cn("h-14 px-0 flex-col gap-0.5 text-xs", label === "Eval" && playEvalBar && "bg-accent-soft border-accent"))}><Icon className="size-5" />{label}</button>
            ))}
          </div>
        )}
      </div>

      {end && dialog && (
        <div className="fixed inset-0 z-30 bg-black/35 grid place-items-center" onClick={() => setDialog(false)} onKeyDown={(e) => e.key === "Escape" && setDialog(false)}>
          <div role="dialog" aria-modal="true" aria-label={REASON_END[end.mine]} className="w-[420px] rounded-3xl bg-raised border border-line shadow-lift p-6 flex flex-col gap-5" onClick={(e) => e.stopPropagation()}>
            <ShushiSays mood={end.mine === "win" ? "cheer" : end.mine === "loss" ? "sad" : "think"} size={104}>
              <h2 className="text-xl font-black">{REASON_END[end.mine]}</h2>
              <p className="text-ink2">{end.reason}. {end.mine === "win" ? "Well played." : end.mine === "loss" ? "Let's find the move where it turned." : "Half a point each."}</p>
            </ShushiSays>
            {!worthSaving ? <p className="text-sm text-ink2 text-center">Too short to review, so it was not saved.</p>
              : save.isError ? <div className="text-center text-sm text-bad">The game could not be saved. {save.error.message}<Button size="sm" variant="secondary" className="ml-2" onClick={store}>Try again</Button></div>
              : g.savedId ? <LinkButton autoFocus size="lg" href={`/games/${g.savedId}`}>Review this game</LinkButton> : <Button size="lg" disabled>Saving...</Button>}
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => onRematch(newGame({ ...g, color: g.label ? g.color : otherSide(g.color) }))}>Rematch</Button>
              <Button variant="secondary" className="flex-1" onClick={onNew}>New game</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
