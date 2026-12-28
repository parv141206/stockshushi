"use client";
import { Chess } from "chess.js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Arrow } from "@/components/board/board";
import { explainBadMove } from "@/lib/chess/explain";
import { epd } from "@/lib/chess/score";
import type { Color, EngineResult, Score } from "@/lib/chess/types";
import { analyse } from "@/lib/engine";
import { play, playMove } from "@/lib/sound";
import type { Step } from "@/lib/chess/course-tree";
import type { Run, RunPlan } from "./run-plan";
import { pickWeighted, surprises, type Replies, type Surprise } from "./select";

const START = new Chess().fen();
const REPLY_MS = 250, FAST_MS = 95;
/** How far below the best move still counts, in centipawns. */
const FINE_LOSS = 30, SURPRISE_LOSS = 50, CLOSE_LOSS = 20;
const CHECK = { depth: 14, movetimeMs: 700 };

export interface Answer { step: Step; course: string; uci: string; learned: boolean; hint: boolean; ms: number }
export interface Stats { correct: number; total: number; missed: string[] }
export type Phase = "auto" | "ask" | "checking" | "wrong" | "done";
export interface Side {
  /** Index of the opponent step that was swapped. */
  at: number;
  reply: Surprise;
  /** UCI moves up to and including the surprise. */
  moves: string[];
  fen: string;
  phase: "intro" | "ask" | "checking" | "bad" | "good" | "shown" | "error";
  text: string;
  /** `score` is the score of this best move, not of the move played. */
  best: { uci: string; san: string; line: string[]; score?: Score } | null;
  played: { uci: string; san: string; fen: string } | null;
  arrows: Arrow[];
}

const cpFor = (r: EngineResult, side: Color) => {
  const s = r.lines[0];
  if (!s) return 0;
  const cp = s.mate !== null ? (s.mate > 0 ? 10000 - s.mate : -10000 - s.mate) : s.cp ?? 0;
  return side === "white" ? cp : -cp;
};
export function tryMove(fen: string, uci: string) {
  const c = new Chess(fen);
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return { san: m.san, fen: c.fen(), mate: c.isCheckmate(), over: c.isGameOver() };
}
export function sanLine(fen: string, pv: string[], n = 6) {
  const c = new Chess(fen);
  return pv.slice(0, n).map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
}
const arrow = (uci: string, color: Arrow["color"]): Arrow => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), color });

/** Stockfish's view of one move: both positions and what the mover lost. */
async function judge(fen: string, uci: string, side: Color, ready?: Promise<EngineResult>) {
  const after = tryMove(fen, uci);
  if (after.mate) return { loss: 0, before: null, after: null };
  const before = await (ready ?? analyse(fen, CHECK));
  if (before.lines[0]?.pv[0] === uci) return { loss: 0, before, after: null };
  const next = after.over ? { fen: after.fen, depth: 0, lines: [] } : await analyse(after.fen, CHECK);
  return { loss: Math.max(0, cpFor(before, side) - cpFor(next, side)), before, after: next };
}

interface Options {
  plan: RunPlan;
  replies: Replies;
  /** Every position of a course, line ends included. */
  positions: (course: string) => Set<string>;
  surpriseOn: boolean;
  onAnswer: (a: Answer) => void;
  onFinish: (s: Stats) => void;
}

/** The training loop. All chess timing and judging lives here; the views only draw it. */
export function useRunner({ plan, replies, positions, surpriseOn, onAnswer, onFinish }: Options) {
  const [run, setRun] = useState<Run | null>(null);
  const [runNo, setRunNo] = useState(0);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("auto");
  /** Shown instead of the line's position while a wrong move is on the board. */
  const [tried, setTried] = useState<{ uci: string; san: string; fen: string } | null>(null);
  const [text, setText] = useState("");
  const [refute, setRefute] = useState<Arrow[]>([]);
  const [hint, setHint] = useState(0);
  const [lastRight, setLastRight] = useState<Step | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [misses, setMisses] = useState(0);
  const [progress, setProgress] = useState(0);
  const stats = useRef<Stats>({ correct: 0, total: 0, missed: [] });
  /** What happened on the current prompt, reset with every new one. */
  const prompt = useRef({ key: "", at: 0, helped: false });
  /** Steps already scored per run; restarting a run does not score it twice. */
  const scored = useRef(new WeakMap<Run, Set<number>>());
  const hadSurprise = useRef(false);
  const usedSurprises = useRef(new Set<string>());
  const bestReady = useRef<Promise<EngineResult> | null>(null);
  /** Bumped whenever the board moves on, so late engine answers are dropped. */
  const token = useRef(0);
  const cb = useRef({ onAnswer, onFinish });
  cb.current = { onAnswer, onFinish };

  const begin = useCallback((r: Run | null) => {
    token.current++;
    setRun(r); setRunNo((n) => n + 1); setIdx(0); setPhase("auto"); setTried(null); setText(""); setRefute([]); setHint(0); setLastRight(null); setSide(null); setMisses(0);
    hadSurprise.current = false;
    prompt.current.key = "";
    setProgress(r ? plan.progress() : 1);
    if (!r) cb.current.onFinish(stats.current);
  }, [plan]);

  const started = useRef<RunPlan | null>(null);
  useEffect(() => {
    // Strict mode mounts twice; the plan must only be pulled once.
    if (started.current === plan) return;
    started.current = plan;
    begin(plan.next());
  }, [plan, begin]);
  useEffect(() => () => { token.current++; }, []);

  const steps = run?.line.steps ?? [];
  const step = steps[idx];
  const me: Color = run?.line.side ?? "white";
  const lastAsk = run?.ask.at(-1) ?? 0;
  const end = run && (run.kind === "recall" || run.kind === "review") ? lastAsk : steps.length - 1;
  const lineFen = idx === 0 ? START : steps[idx - 1]!.after;

  const options = useCallback((upTo: number) => {
    if (!run) return [];
    const known = positions(run.line.course);
    return surprises(run.line, upTo, replies, (key, uci) => {
      const s = run.line.steps.find((x) => x.epd === key)!;
      return usedSurprises.current.has(`${key} ${uci}`) || known.has(epd(tryMove(s.before, uci).fen));
    });
  }, [run, replies, positions]);

  const surprise = useCallback((pool: Surprise[]) => {
    if (!run) return;
    // Later positions are the ones the user has just studied, so lean that way.
    const pick = pickWeighted(pool.map((item) => ({ item, weight: item.share * (1 + item.at / 4) })), Math.random);
    if (!pick) return;
    const t = ++token.current;
    const base = run.line.steps[pick.at]!;
    usedSurprises.current.add(`${base.epd} ${pick.uci}`);
    hadSurprise.current = true;
    const after = tryMove(base.before, pick.uci);
    const s: Side = { at: pick.at, reply: pick, moves: [...run.line.steps.slice(0, pick.at).map((x) => x.uci), pick.uci], fen: base.before, phase: "intro", text: "", best: null, played: null, arrows: [] };
    setTried(null); setRefute([]); setText(""); setHint(0);
    setSide(s);
    setTimeout(() => {
      if (t !== token.current) return;
      playMove(pick.san);
      setSide({ ...s, fen: after.fen, phase: "ask" });
      // Think while the user thinks, so the verdict is quick.
      bestReady.current = analyse(after.fen, { depth: 16, movetimeMs: 1200 });
      bestReady.current.catch(() => undefined);
    }, 600);
  }, [run]);

  /* Everything that plays itself: the way to the question, and the opponent's replies. */
  useEffect(() => {
    if (!run || phase !== "auto" || side) return;
    if (idx > end) {
      const pool = surpriseOn && run.kind === "drill" && !hadSurprise.current ? options(steps.length - 1) : [];
      const t = setTimeout(() => { setPhase("done"); if (pool.length) surprise(pool); }, pool.length ? 700 : 120);
      return () => clearTimeout(t);
    }
    if (run.ask.includes(idx)) {
      const key = `${runNo}:${idx}`;
      if (prompt.current.key !== key) prompt.current = { key, at: Date.now(), helped: false };
      setHint(0); setMisses(0);
      setPhase("ask");
      return;
    }
    const s = steps[idx]!;
    const t = setTimeout(() => {
      if (surpriseOn && run.kind === "drill" && !s.mine && idx > run.ask[0]! && !hadSurprise.current) {
        const here = options(idx).filter((x) => x.at === idx);
        if (Math.random() < Math.min(0.35, here.reduce((a, x) => a + x.share, 0))) return surprise(here);
      }
      if (idx >= run.ask[0]!) playMove(s.san);
      setIdx(idx + 1);
    }, idx < run.ask[0]! ? FAST_MS : REPLY_MS);
    return () => clearTimeout(t);
  }, [run, runNo, idx, phase, side, end, steps, surpriseOn, options, surprise]);

  /** Counts the first answer on this prompt only. */
  const score = (value: number, uci: string) => {
    if (!run || !step) return;
    const seen = scored.current.get(run) ?? new Set();
    if (seen.has(idx)) return;
    scored.current.set(run, seen.add(idx));
    if (run.kind === "learn") {
      plan.learned(step.epd);
      return cb.current.onAnswer({ step, course: run.line.course, uci: step.uci, learned: true, hint: false, ms: 0 });
    }
    // A repeat of a miss is practice, not part of the result.
    if (run.kind !== "recall") {
      stats.current.total++;
      stats.current.correct += value;
      if (!value) stats.current.missed.push(step.san);
    }
    if (!value) { plan.miss(run, idx); setProgress(plan.progress()); }
    cb.current.onAnswer({ step, course: run.line.course, uci, learned: false, hint: prompt.current.helped, ms: Date.now() - prompt.current.at });
  };

  const answerLine = async (uci: string) => {
    if (!run || !step || phase !== "ask") return;
    if (uci === step.uci) {
      score(prompt.current.helped && run.kind !== "learn" ? 0.5 : 1, uci);
      playMove(step.san);
      setLastRight(step); setHint(0); setText("");
      setIdx(idx + 1); setPhase("auto");
      return;
    }
    if (run.kind === "learn") {
      play("error");
      setText(`Not this time. Follow the arrow and play ${step.san}.`);
      return;
    }
    const move = tryMove(step.before, uci);
    /** No lapse and no extra click: the piece goes back and the user can move at once. */
    const soft = (why: string) => { setTried(null); setText(why); setPhase("ask"); setHint(2); };
    if (step.accept.includes(uci)) {
      score(1, uci);
      return soft(`${move.san} is in your course too. This line goes ${step.san}, so play that one now.`);
    }
    if (positions(run.line.course).has(epd(move.fen))) {
      prompt.current.helped = true;
      return soft(`Good move, it reaches a position you know by another road. Here our course plays ${step.san}.`);
    }
    const t = ++token.current;
    setTried({ uci, ...move }); setPhase("checking"); setText("");
    playMove(move.san);
    try {
      const v = await judge(step.before, uci, me);
      if (t !== token.current) return;
      if (v.loss <= FINE_LOSS || !v.before || !v.after) {
        prompt.current.helped = true;
        return soft(`Good move, but our course plays ${step.san}. Try that one.`);
      }
      score(0, uci);
      play("error");
      const why = explainBadMove(step.before, uci, v.before, v.after);
      const answer = v.after.lines[0]?.pv[0];
      setText(why.text);
      setRefute(why.arrows.length ? why.arrows : answer ? [arrow(answer, "red")] : []);
      setMisses((n) => n + 1);
      setPhase("wrong");
    } catch {
      if (t !== token.current) return;
      prompt.current.helped = true;
      soft(`I could not check that move just now. Our course plays ${step.san}.`);
    }
  };

  const answerSide = async (uci: string) => {
    if (!side || side.phase !== "ask") return;
    const t = ++token.current;
    const move = tryMove(side.fen, uci);
    const played = { uci, san: move.san, fen: move.fen };
    playMove(move.san);
    setSide({ ...side, phase: "checking", played, arrows: [], text: "" });
    try {
      const v = await judge(side.fen, uci, me, bestReady.current ?? undefined);
      if (t !== token.current) return;
      if (!v.before) return setSide({ ...side, phase: "good", played, text: "Checkmate. That settles it.", best: { uci, san: move.san, line: [move.san] } });
      const top = v.before.lines[0]!;
      const line = sanLine(side.fen, top.pv);
      const best = { uci: top.pv[0]!, san: line[0]!, line, score: top };
      const result = { ...side, played, best };
      if (v.loss <= SURPRISE_LOSS || !v.after) {
        play("confirmation");
        return setSide({ ...result, phase: "good", text: best.uci === uci ? `${move.san} is Stockfish's first choice too.` : v.loss <= CLOSE_LOSS ? `${move.san} works well. Stockfish likes ${best.san} a touch more.` : `${move.san} is playable, but ${best.san} is clearly better. Worth remembering.` });
      }
      play("error");
      const reply = v.after.lines[0]?.pv[0];
      const why = explainBadMove(side.fen, uci, v.before, v.after);
      setSide({ ...result, phase: "bad", text: why.text, arrows: why.arrows.length ? why.arrows : reply ? [arrow(reply, "red")] : [] });
    } catch {
      if (t === token.current) setSide({ ...side, phase: "error", played: null, text: "Stockfish did not answer, so I cannot judge this one." });
    }
  };

  const next = useCallback(() => begin(plan.next()), [begin, plan]);
  const retry = useCallback(() => {
    if (side) return setSide({ ...side, phase: "ask", played: null, arrows: [], text: "" });
    setTried(null); setRefute([]); setPhase("ask");
    if (phase === "wrong") setText("");
    // Two misses in a row: guessing teaches nothing, so point at the piece.
    if (phase === "wrong" && misses >= 2) setHint(1);
  }, [side, phase, misses]);

  /* Answers in a review flow on by themselves. */
  useEffect(() => {
    if (!run || phase !== "done" || side || (run.kind !== "recall" && run.kind !== "review")) return;
    const t = setTimeout(next, 650);
    return () => clearTimeout(t);
  }, [run, phase, side, next]);

  const showBest = async () => {
    if (!side) return;
    const t = ++token.current;
    try {
      const r = await (bestReady.current ?? analyse(side.fen, CHECK));
      if (t !== token.current || !r.lines[0]) return;
      const line = sanLine(side.fen, r.lines[0].pv);
      const best = { uci: r.lines[0].pv[0]!, san: line[0]!, line, score: r.lines[0] };
      setSide({ ...side, phase: "shown", played: null, best, text: `Stockfish plays ${best.san}.`, arrows: [arrow(best.uci, "green")] });
    } catch {
      if (t === token.current) setSide({ ...side, phase: "error", played: null, text: "Stockfish did not answer, so I cannot judge this one." });
    }
  };
  /** Back to the line, at the move where the surprise cut in. */
  const leaveSide = () => {
    if (!side) return;
    token.current++;
    if (phase !== "done") { setIdx(side.at); setPhase("auto"); }
    setSide(null);
  };
  const reached = phase === "done" ? steps.length - 1 : idx - 1;
  const pool = run && run.kind !== "learn" || phase === "done" ? options(reached) : [];
  /** Prefer the move just played, so it reads as "what if they had played this instead". */
  const startSurprise = () => {
    const here = phase === "done" ? [] : pool.filter((x) => x.at === reached);
    surprise(here.length ? here : pool);
  };
  const askHint = () => {
    if (side || !run || phase !== "ask" || run.kind === "learn") return;
    prompt.current.helped = true;
    setHint((h) => Math.min(2, h + 1));
  };

  const learning = run?.kind === "learn" && phase === "ask" && step;
  const arrows: Arrow[] = side ? side.arrows : phase === "wrong" ? refute : learning ? [arrow(step.uci, "green")] : hint === 2 && phase === "ask" && step ? [arrow(step.uci, "blue")] : [];
  const marks: Record<string, "good" | "bad" | "hint"> = {};
  const bad = side ? side.phase === "bad" && side.played : phase === "wrong" && tried;
  if (bad) marks[bad.uci.slice(2, 4)] = "bad";
  if (side?.phase === "good" && side.played) marks[side.played.uci.slice(2, 4)] = "good";
  if (!side && hint >= 1 && phase === "ask" && step) marks[step.uci.slice(0, 2)] = "hint";
  if (!side && phase === "auto" && lastRight && steps[idx - 1] === lastRight) marks[lastRight.uci.slice(2, 4)] = "good";

  return {
    run, runNo, idx, step, phase, text, misses, side, lastRight, progress, me, arrows, marks,
    fen: side ? side.played?.fen ?? side.fen : tried?.fen ?? lineFen,
    lastMove: side ? side.played?.uci ?? (side.phase === "intro" ? steps[side.at - 1]?.uci : side.reply.uci) : tried?.uci ?? steps[idx - 1]?.uci ?? null,
    tried,
    canAnother: !!side && pool.length > 0,
    canSurprise: !side && pool.length > 0 && (phase === "ask" || phase === "done"),
    onMove: (uci: string) => void (side ? answerSide(uci) : answerLine(uci)),
    next, retry, askHint, startSurprise, showBest, leaveSide,
    restart: () => run && begin(run),
    skipLearn: () => run && begin(plan.skipLearn(run)),
  };
}
export type Runner = ReturnType<typeof useRunner>;
