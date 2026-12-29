"use client";
import type { inferRouterOutputs } from "@trpc/server";
import { keepPreviousData } from "@tanstack/react-query";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { ArrowLeft, BookOpen, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ExternalLink, FlipVertical2, Network, Play, RotateCcw, Share2, SkipForward, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board, type Arrow } from "@/components/board/board";
import { EvalBar } from "@/components/board/eval-bar";
import { ShushiSays, type Mood } from "@/components/mascot/shushi";
import { Button, Chip, LinkButton, Progress, Segmented, Spinner } from "@/components/ui";
import { resultScore } from "@/lib/chess/classify";
import { formatScore } from "@/lib/chess/score";
import { pvToSan } from "@/lib/chess/tactics";
import type { Color, MoveReview, Score } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { play, playMove } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import type { AppRouter } from "@/server/api/root";
import { BoardStage } from "./board-stage";
import { ClassBadge, classOf, isBad, isDrill } from "./class-badge";
import { EngineLines } from "./engine-lines";
import { EvalGraph } from "./eval-graph";
import { formatDate, moveNo, OUTCOME, outcomeOf, sourceName } from "./format";
import { judgeMove, playUci } from "./judge";
import { LineMap } from "./line-map";
import { MoveList } from "./move-list";
import { OpeningPanel } from "./opening-panel";
import { SharePgn } from "./share-pgn";
import { startReviews, useRunner } from "./review-runner";
import { ReviewSummary } from "./review-summary";
import { useLiveEval } from "./use-live-eval";

interface Pos { san: string; uci: string; before: string; fen: string; color: Color }
/** A line away from the game: my own "what if" moves, or the engine's best line played out. */
interface Side { from: number; start: string; moves: { san: string; uci: string; fen: string }[]; at: number; kind: "whatif" | "best"; playing: boolean }
/** Finding the better move at `ply`. */
interface Retry { ply: number; status: "ask" | "judging" | "wrong" | "right"; text: string; uci?: string; fen?: string }

export function GamePage({ id, startPly }: { id: string; startPly: number | null }) {
  const { data: game, error } = api.games.get.useQuery({ id }, { staleTime: Infinity });
  if (error) return <Center><ShushiSays mood="sad">{error.data?.code === "NOT_FOUND" ? "I cannot find this game. It may have been removed." : `I could not open this game. ${error.message}`}</ShushiSays><LinkButton href="/games" variant="secondary">Back to my games</LinkButton></Center>;
  if (!game) return <Center><Spinner label="Opening the game" /></Center>;
  return <Review game={game} startPly={startPly} />;
}
const Center = ({ children }: { children: React.ReactNode }) => <div className="h-full grid place-content-center justify-items-center gap-5 p-8">{children}</div>;

type Game = inferRouterOutputs<AppRouter>["games"]["get"];

function Review({ game, startPly }: { game: Game; startPly: number | null }) {
  const utils = api.useUtils();
  const router = useRouter();
  const me = game.myColor;
  const run = useRunner();
  const running = run.id === game.id;
  const failed = run.errors[game.id];
  const moves: MoveReview[] = game.review?.moves ?? (running ? run.partial : []);

  const line = useMemo<Pos[]>(() => {
    const c = new Chess();
    c.loadPgn(game.pgn);
    return c.history({ verbose: true }).map((m) => ({ san: m.san, uci: m.lan, before: m.before, fen: m.after, color: m.color === "w" ? "white" : "black" }));
  }, [game.pgn]);
  const [ply, setPly] = useState(Math.min(startPly ?? 0, line.length));
  const [flipped, setFlipped] = useState(false);
  const [side, setSide] = useState<Side | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [tab, setTab] = useState<"moves" | "opening" | "summary" | null>(null);
  const [sharing, setSharing] = useState(false);
  const [mapping, setMapping] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const judging = useRef<AbortController | null>(null);
  const remove = api.games.remove.useMutation({ onSuccess: () => { void utils.games.list.invalidate(); void utils.mistakes.invalidate(); void utils.progress.invalidate(); router.push("/games"); } });
  const orientation: Color = flipped ? (me === "white" ? "black" : "white") : me;

  // An unreviewed game starts its review as soon as it is opened.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || game.review) return;
    asked.current = true;
    startReviews([game.id], utils, true);
  }, [game.id, game.review, utils]);

  const leave = useCallback(() => { judging.current?.abort(); setSide(null); setRetry(null); }, []);
  const go = useCallback((to: number) => {
    leave();
    const p = Math.max(0, Math.min(line.length, to));
    setPly(p);
    if (p > 0) playMove(line[p - 1]!.san);
  }, [leave, line]);

  const step = useCallback((d: 1 | -1) => {
    if (side) {
      const at = side.at + d;
      if (at < 0) return leave();
      if (at <= side.moves.length) { setSide({ ...side, at, playing: false }); if (at > 0) playMove(side.moves[at - 1]!.san); }
    } else go(retry ? retry.ply - (d === -1 ? 1 : 0) : ply + d);
  }, [side, retry, ply, go, leave]);

  const nextBad = useMemo(() => {
    const mine = moves.filter((m) => m.color === me && isDrill(m.cls));
    return mine.find((m) => m.ply > ply) ?? mine[0] ?? null;
  }, [moves, me, ply]);

  const showBest = useCallback((m: MoveReview) => {
    const c = new Chess(m.fenBefore);
    const played: Side["moves"] = [];
    for (const san of m.bestLine) { const r = c.move(san); played.push({ san: r.san, uci: r.lan, fen: c.fen() }); }
    judging.current?.abort();
    setRetry(null);
    setSide({ from: m.ply - 1, start: m.fenBefore, moves: played, at: 0, kind: "best", playing: true });
  }, []);
  useEffect(() => {
    if (!side?.playing) return;
    if (side.at >= side.moves.length) return setSide({ ...side, playing: false });
    const t = setTimeout(() => { playMove(side.moves[side.at]!.san); setSide({ ...side, at: side.at + 1 }); }, side.at === 0 ? 450 : 950);
    return () => clearTimeout(t);
  }, [side]);

  const cur = ply > 0 ? moves[ply - 1] : undefined;
  const canRetry = cur && isBad(cur.cls) && cur.bestUci ? cur : null;

  const startRetry = useCallback((m: MoveReview) => { setSide(null); setRetry({ ply: m.ply, status: "ask", text: "" }); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const onButton = !!t.closest("button,a");
      const act: Record<string, (() => void) | undefined> = {
        ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => go(0), End: () => go(line.length),
        f: () => setFlipped((x) => !x), n: nextBad ? () => go(nextBad.ply) : undefined, Escape: leave,
        b: cur && cur.bestLine.length ? () => showBest(cur) : undefined, r: canRetry ? () => startRetry(canRetry) : undefined,
        " ": onButton ? undefined : () => step(1),
      };
      const f = act[e.key];
      if (f) { e.preventDefault(); f(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go, line.length, nextBad, leave, cur, canRetry, showBest, startRetry]);

  /* ---------- What the board shows ---------- */
  const retryMove = retry ? moves[retry.ply - 1] : undefined;
  const sideAt = side && side.at > 0 ? side.moves[side.at - 1]! : null;
  const fen = side ? (sideAt?.fen ?? side.start) : retry ? (retry.fen ?? retryMove!.fenBefore) : ply > 0 ? line[ply - 1]!.fen : line[0]!.before;
  const lastMove = side ? sideAt?.uci : retry ? (retry.fen ? retry.uci : line[retry.ply - 2]?.uci) : line[ply - 1]?.uci;
  const lineCount = useSettings((s) => s.engineLines);
  const save = useSaveSettings();
  const [hover, setHover] = useState<string | null>(null);
  // The review itself needs the processor, and lines would give the answer away while I look for a better move.
  const linesOff = retry ? "Hidden while you look for the move." : running ? "The lines start when the review is done." : null;
  const live = useLiveEval(!mapping && (side || (lineCount > 0 && !linesOff)) ? fen : null, Math.max(1, lineCount));
  const liveLine = live.result?.lines[0];
  useEffect(() => setHover(null), [fen]);

  // The moves that led to the board, side line included, and the opening they make.
  const path = useMemo(() => [...line.slice(0, side ? side.from : retry ? retry.ply - 1 : ply).map((m) => m.uci), ...(side ? side.moves.slice(0, side.at).map((m) => m.uci) : [])], [line, side, retry, ply]);
  const standard = line[0]!.before === DEFAULT_POSITION;
  const whole = useMemo(() => (side ? [...line.slice(0, side.from), ...side.moves] : line).slice(0, 40).map((m) => m.uci), [line, side]);
  const names = api.book.lineNames.useQuery({ moves: whole }, { enabled: standard, placeholderData: keepPreviousData, staleTime: Infinity });
  const opening = names.data?.filter((n) => n.ply <= path.length).at(-1) ?? null;
  const before = names.data?.filter((n) => n.ply < path.length).at(-1) ?? null;
  const newName = !side && opening && opening.ply === ply && opening.name !== before?.name ? opening.name : null;

  const score: Score | null = side ? (live.result ? resultScore(live.result) : null) : retryMove ? retryMove.scoreBefore : ply > 0 ? (cur?.scoreAfter ?? null) : (moves[0]?.scoreBefore ?? null);
  // The live search looks deeper than the review did, so its number wins once it has caught up.
  const shownScore = !side && !retry && live.result && live.result.depth > (game.review?.depth ?? 99) ? resultScore(live.result) : score;
  const better = cur && cur.bestUci && cur.bestUci !== cur.uci && cur.cls !== "book" ? cur : null;
  const arrows: Arrow[] = hover ? [{ from: hover.slice(0, 2), to: hover.slice(2, 4), color: "blue" }] : side
    ? side.kind === "whatif" && liveLine?.pv[0] ? [{ from: liveLine.pv[0].slice(0, 2), to: liveLine.pv[0].slice(2, 4), color: "blue" }] : []
    : retry ? []
    : better ? [...(cur!.arrows ?? []), { from: better.bestUci!.slice(0, 2), to: better.bestUci!.slice(2, 4), color: "green" }] : (cur?.arrows ?? []);
  const marks = retry?.uci && (retry.status === "right" || retry.status === "wrong") ? { [retry.uci.slice(2, 4)]: retry.status === "right" ? ("good" as const) : ("bad" as const) } : undefined;
  const badge = !side && !retry && cur ? { square: cur.uci.slice(2, 4), node: <ClassBadge cls={cur.cls} size={30} ring /> } : null;

  const onMove = (uci: string) => {
    if (retry && retryMove) {
      if (retry.status === "right" || retry.status === "judging") return;
      judging.current?.abort();
      const ctl = (judging.current = new AbortController());
      setRetry({ ply: retry.ply, status: "judging", text: "", uci });
      judgeMove({ fen: retryMove.fenBefore, uci, bestUci: retryMove.bestUci, accept: retryMove.accept, depth: useSettings.getState().engineDepth, signal: ctl.signal }).then((v) => {
        if (ctl.signal.aborted) return;
        if (v.ok) { playMove(v.san); play("confirmation"); } else play("error");
        setRetry({ ply: retry.ply, status: v.ok ? "right" : "wrong", text: v.ok ? v.san : `${v.san}? ${v.why}`, uci, fen: v.ok ? v.fenAfter : undefined });
      }).catch((e: Error) => { if (!ctl.signal.aborted) setRetry({ ply: retry.ply, status: "wrong", text: `I could not check that move. ${e.message}` }); });
      return;
    }
    const m = playUci(fen, uci);
    if (!m) return;
    if (!side && line[ply]?.uci === m.uci) return go(ply + 1);
    playMove(m.san);
    setTab("moves"); // where the new line is listed
    const base: Side = side ?? { from: ply, start: fen, moves: [], at: 0, kind: "whatif", playing: false };
    setSide({ ...base, moves: [...base.moves.slice(0, base.at), m], at: base.at + 1, kind: "whatif", playing: false });
  };

  /** Plays engine moves from the board on, as a side line. */
  const playLine = (ucis: string[]) => {
    const base: Side = side ?? { from: ply, start: fen, moves: [], at: 0, kind: "whatif", playing: false };
    const added: Side["moves"] = [];
    for (const uci of ucis) {
      const m = playUci(added.at(-1)?.fen ?? fen, uci);
      if (!m) break;
      added.push(m);
    }
    if (!added.length) return;
    playMove(added.at(-1)!.san);
    setSide({ ...base, moves: [...base.moves.slice(0, base.at), ...added], at: base.at + added.length, kind: "whatif", playing: false });
  };

  /** A line from the map: the part that was really played is the game, the rest a side line. */
  const openLine = (from: number, ucis: string[]) => {
    setMapping(false);
    const off = ucis.findIndex((u, i) => line[from + i]?.uci !== u);
    if (off < 0) return go(from + ucis.length);
    const at = from + off, start = at ? line[at - 1]!.fen : line[0]!.before;
    const added: Side["moves"] = [];
    for (const uci of ucis.slice(off)) { const m = playUci(added.at(-1)?.fen ?? start, uci); if (!m) break; added.push(m); }
    judging.current?.abort();
    setRetry(null); setPly(at); setTab("moves");
    setSide({ from: at, start, moves: added, at: added.length, kind: "whatif", playing: false });
  };

  /* ---------- What Shushi says ---------- */
  let mood: Mood = "happy";
  let says: React.ReactNode;
  let actions: React.ReactNode = null;
  if (side) {
    mood = "think";
    says = (
      <>
        <p className="font-bold">{side.kind === "best" ? "The engine's line" : "What if..."}</p>
        <p className="mt-1 flex flex-wrap gap-x-1.5 text-sm">
          {side.moves.map((m, i) => (
            <button key={i} type="button" onClick={() => setSide({ ...side, at: i + 1, playing: false })} className={cn("rounded-md px-1 hover:bg-accent-soft", i + 1 === side.at && "bg-accent-soft font-bold")}>
              {(i === 0 || (side.from + i) % 2 === 0) && <span className="text-ink3">{moveNo(side.from + i + 1)} </span>}{m.san}
            </button>
          ))}
        </p>
        <p className="mt-1 text-sm text-ink2 min-h-10">
          {live.error ? `The engine is not answering. ${live.error}` : !live.result ? "Thinking..." : !liveLine ? (score?.mate ? "Checkmate." : "That is a draw.")
            : <><b className="text-ink tabular-nums">{formatScore(liveLine)}</b> at depth {live.result.depth}. Best is {pvToSan(fen, liveLine.pv, 5).join(" ")}</>}
        </p>
      </>
    );
  } else if (retry && retryMove) {
    mood = retry.status === "right" ? "cheer" : retry.status === "wrong" ? "sad" : "think";
    says = retry.status === "right" ? <><b>Yes, {retry.text} is the way.</b> {retry.uci === retryMove.bestUci ? "That is the engine's first choice too." : `The engine's first choice is ${retryMove.bestSan}, and yours is just as good.`}</>
      : retry.status === "judging" ? "Let me check that..."
      : retry.status === "wrong" ? <>{retry.text} <b>Try again.</b></>
      : <><b>{retryMove.color === me ? "You" : "They"} played {retryMove.san} here.</b> Find something better for {retryMove.color}.</>;
    actions = retry.status === "right"
      ? <Button size="sm" onClick={() => go(retry.ply)}>Back to the game</Button>
      : <><Button size="sm" variant="secondary" onClick={() => showBest(retryMove)}>Show me</Button><Button size="sm" variant="ghost" onClick={leave}>Cancel</Button></>;
  } else if (cur) {
    const c = classOf(cur.cls);
    mood = cur.cls === "blunder" || cur.cls === "mistake" ? (cur.color === me ? "sad" : "wow") : cur.cls === "miss" || cur.cls === "inaccuracy" ? "think" : cur.cls === "brilliant" || cur.cls === "great" ? "cheer" : "happy";
    says = <><p className="flex items-center gap-2 font-bold"><ClassBadge cls={cur.cls} size={20} /><span>{cur.san} {c.says}</span><span className="ml-auto text-sm tabular-nums text-ink2">{formatScore(shownScore ?? cur.scoreAfter)}</span></p><p className="mt-1 text-sm">{cur.explanation}{isBad(cur.cls) && cur.bestSan && !cur.explanation.includes(cur.bestSan) ? ` Best was ${cur.bestSan}.` : ""}{newName && ` This is the ${newName}.`}</p></>;
    if (cur.bestLine.length && isBad(cur.cls)) actions = <><Button size="sm" onClick={() => startRetry(cur)}>Find the better move</Button><Button size="sm" variant="secondary" onClick={() => showBest(cur)}><Play className="size-3.5" />Show best line</Button></>;
    else if (better?.bestLine.length) actions = <Button size="sm" variant="secondary" onClick={() => showBest(better)}><Play className="size-3.5" />Show {better.bestSan} instead</Button>;
  } else if (failed) {
    mood = "sad";
    says = <>The review stopped. {failed}</>;
    actions = <Button size="sm" onClick={() => startReviews([game.id], utils, true)}>Try again</Button>;
  } else if (!game.review) {
    mood = "think";
    says = ply > 0 ? "I have not reached this move yet." : "I am going through your game move by move. Look around while I work.";
  } else {
    const bad = moves.filter((m) => m.color === me && isDrill(m.cls)).length;
    const acc = Math.round(game.review.accuracy[me]);
    mood = bad === 0 ? "cheer" : "happy";
    says = <><b>You played at {acc}% accuracy.</b> {bad === 0 ? "No real mistakes. I am proud of you." : `${bad} ${bad === 1 ? "moment" : "moments"} to learn from. They are in your mistakes drill now.`}</>;
    if (nextBad) actions = <><Button size="sm" onClick={() => go(nextBad.ply)}>Show the first one</Button><LinkButton size="sm" variant="secondary" href="/mistakes">Drill mistakes</LinkButton></>;
  }

  const shownTab = tab ?? (ply === 0 && !side ? "summary" : "moves");
  const out = OUTCOME[outcomeOf(game.result, me)];
  const strip = (c: Color) => {
    const elo = c === "white" ? game.whiteElo : game.blackElo;
    return (
      <div className="flex-1 flex items-center gap-2 text-sm min-w-0">
        <span className={cn("size-3.5 rounded-[5px] border border-ink3 shrink-0", c === "white" ? "bg-[#fbf8f2]" : "bg-[#3a3532]")} />
        <span className="font-bold truncate">{game[c]}</span>{elo && <span className="text-ink2 tabular-nums">{elo}</span>}{c === me && <Chip tone="accent" className="h-5">You</Chip>}
        {game.review && <span className="ml-auto font-semibold tabular-nums">{Math.round(game.review.accuracy[c])}% <span className="text-ink2 font-normal">accuracy</span></span>}
      </div>
    );
  };
  const other: Color = orientation === "white" ? "black" : "white";
  const nav = "size-10 px-0";

  return (
    <div className="h-full flex flex-col px-5 pb-4 min-h-0">
      <header className="h-14 shrink-0 flex items-center gap-3">
        <LinkButton href="/games" variant="ghost" size="sm" aria-label="Back to games" className="px-2"><ArrowLeft className="size-4" /></LinkButton>
        <h1 className="font-black text-lg truncate">{game.white} vs {game.black}</h1>
        <Chip tone={out.tone}>{out.label}</Chip>
        <span className="text-sm text-ink2 truncate min-w-0">{[game.opening, formatDate(game.playedAt), game.speed, sourceName(game.source)].filter(Boolean).join(" · ")}</span>
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <Button size="sm" variant="secondary" className="mr-1" disabled={!!linesOff} title={linesOff ?? "Explore the lines from here as a map of boards"} onClick={() => { if (side?.playing) setSide({ ...side, playing: false }); setMapping(true); }}><Network className="size-4" />Line map</Button>
          {game.url && <a href={game.url} target="_blank" rel="noreferrer" aria-label="Open the original game" title="Open the original game" className="size-8 grid place-items-center rounded-xl text-ink2 hover:bg-accent-soft"><ExternalLink className="size-4" /></a>}
          <Button size="sm" variant="ghost" className="px-2" aria-label="Export this game" title="Export PGN" onClick={() => setSharing(true)}><Share2 className="size-4" /></Button>
          {game.review && !running && <Button size="sm" variant="ghost" className="px-2" aria-label="Review again" title="Review again" onClick={() => { leave(); startReviews([game.id], utils, true); }}><RotateCcw className="size-4" /></Button>}
          {confirmRemove
            ? <><Button size="sm" variant="bad" disabled={remove.isPending} onClick={() => remove.mutate({ ids: [game.id] })}>Remove game and its drills</Button><Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>Keep</Button></>
            : <Button size="sm" variant="ghost" className="px-2" aria-label="Remove this game" title="Remove this game" onClick={() => setConfirmRemove(true)}><Trash2 className="size-4" /></Button>}
        </div>
      </header>
      {mapping && <LineMap orientation={orientation} ply={side ? side.from : ply} branch={side?.moves.slice(0, side.at).map((m) => m.uci)}
        start={line[0]!.before} game={line.map((m, i) => ({ uci: m.uci, fen: m.fen, score: moves[i]?.scoreAfter, depth: game.review?.depth }))}
        onClose={() => setMapping(false)} onUse={openLine} />}
      {sharing && <SharePgn game={game} fen={fen} onClose={() => setSharing(false)} />}
      <div className="flex-1 min-h-0 flex gap-5">
        <BoardStage top={strip(other)} bottom={strip(orientation)} bar={<EvalBar score={shownScore} orientation={orientation} />}>
          <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={lastMove} arrows={arrows} marks={marks} badge={badge} />
        </BoardStage>
        <aside className="w-[380px] xl:w-[420px] shrink-0 min-h-0 flex flex-col gap-3" aria-label="Review">
          <div className="shrink-0 min-h-[8.9rem] flex flex-col justify-end">
            <ShushiSays mood={mood} size={56}>{says}</ShushiSays>
            <div className="mt-2 h-9 flex items-center justify-end gap-2">{actions}</div>
          </div>
          {running && <div className="shrink-0 flex items-center gap-3 text-sm text-ink2"><Progress value={run.total ? run.done / run.total : 0} className="flex-1" label="Review progress" /><span className="tabular-nums">{run.done} of {run.total || "..."}</span></div>}
          <EvalGraph moves={moves} total={line.length} ply={side ? side.from : retry ? retry.ply - 1 : ply} me={me} onPick={go} />
          <div className="flex-1 min-h-0 flex flex-col rounded-3xl border border-line bg-raised shadow-soft overflow-hidden">
            <div className="shrink-0 p-2 border-b border-line"><Segmented label="Panel" value={shownTab} onChange={setTab} options={[{ value: "moves", label: "Moves" }, { value: "opening", label: "Opening" }, { value: "summary", label: "Summary" }]} /></div>
            {shownTab === "moves" && <>
              <EngineLines fen={fen} live={live} count={lineCount} onCount={(engineLines) => save({ engineLines })} note={linesOff} onPlay={playLine} onHover={setHover} />
              {opening && <button type="button" onClick={() => setTab("opening")} title="Plans and popular moves" className="shrink-0 h-9 px-3.5 flex items-center gap-2 border-b border-line text-sm text-left hover:bg-accent-soft"><BookOpen className="size-4 shrink-0 text-accent" /><span className="truncate font-semibold">{opening.name}</span><span className="ml-auto text-xs text-ink3">{opening.eco}</span></button>}
            </>}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {shownTab === "opening" ? (retry ? <p className="p-6 text-center text-sm text-ink2">Hidden while you look for the move.</p>
                : <OpeningPanel fen={fen} moves={path} name={opening} me={me} review={game.review} line={line} onLine={!side} next={side ? side.moves[side.at]?.uci : line[ply]?.uci} onPlay={onMove} onHover={setHover} />)
              : shownTab === "moves" ? <MoveList line={line} moves={moves} ply={side ? side.from : ply} onPick={go} side={side} onSide={(at) => side && setSide({ ...side, at, playing: false })} onLeave={leave} /> : <ReviewSummary game={game} moves={moves} line={line} onPick={go} ply={ply} />}
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-1.5">
            <Button variant="secondary" className={nav} aria-label="Start of the game" title="Home" onClick={() => go(0)}><ChevronFirst className="size-5" /></Button>
            <Button variant="secondary" className={nav} aria-label="Previous move" title="Left arrow" onClick={() => step(-1)}><ChevronLeft className="size-5" /></Button>
            <Button variant="secondary" className={nav} aria-label="Next move" title="Right arrow" onClick={() => step(1)}><ChevronRight className="size-5" /></Button>
            <Button variant="secondary" className={nav} aria-label="End of the game" title="End" onClick={() => go(line.length)}><ChevronLast className="size-5" /></Button>
            <Button variant="secondary" className={nav} aria-label="Flip the board" title="F" onClick={() => setFlipped((x) => !x)}><FlipVertical2 className="size-4" /></Button>
            {side ? <Button className="ml-auto" title="Escape" onClick={leave}><Undo2 className="size-4" />Back to the game</Button>
            : <Button className="ml-auto" title="N" disabled={!nextBad} onClick={() => nextBad && go(nextBad.ply)}><SkipForward className="size-4" />Next mistake</Button>}
          </div>
        </aside>
      </div>
    </div>
  );
}
