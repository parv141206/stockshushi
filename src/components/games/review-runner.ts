"use client";
import { create } from "zustand";
import type { MoveReview } from "@/lib/chess/types";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";

interface RunnerState {
  /** Being reviewed now. */
  id: string | null;
  done: number;
  total: number;
  /** Moves reviewed so far. */
  partial: MoveReview[];
  /** Still waiting, first one next. */
  queue: string[];
  /** Games finished since the queue was last empty. */
  finished: number;
  errors: Record<string, string>;
}
const idle = { id: null, done: 0, total: 0, partial: [] as MoveReview[] };
/** Lives outside the pages, so a queue keeps going while you look at something else. */
export const useRunner = create<RunnerState>(() => ({ ...idle, queue: [], finished: 0, errors: {} }));

type Utils = ReturnType<typeof api.useUtils>;
let abort: AbortController | null = null;
let looping = false;

async function reviewOne(id: string, utils: Utils, signal: AbortSignal) {
  const { reviewGame } = await import("@/lib/chess/review");
  const game = await utils.client.games.get.query({ id });
  const review = await reviewGame({
    pgn: game.pgn,
    depth: useSettings.getState().engineDepth,
    signal,
    player: game.myColor,
    isBook: async (fen) => (await utils.book.moves.fetch({ fen }, { staleTime: Infinity })).total > 0,
    onProgress: (done, total, partial) => { if (!signal.aborted) useRunner.setState({ done, total, partial: [...partial] }); },
  });
  await utils.client.games.saveReview.mutate({ id, review });
  utils.games.get.setData({ id }, { ...game, review, reviewedAt: Date.now() });
  // Wait, so the list never offers to review it again.
  await utils.games.list.invalidate();
  void utils.mistakes.invalidate();
  void utils.progress.invalidate();
}

async function loop(utils: Utils) {
  if (looping) return;
  looping = true;
  for (let id = useRunner.getState().queue[0]; id; id = useRunner.getState().queue[0]) {
    const errors = { ...useRunner.getState().errors };
    delete errors[id];
    useRunner.setState((s) => ({ ...idle, id, queue: s.queue.slice(1), errors }));
    abort = new AbortController();
    const { signal } = abort;
    try {
      await reviewOne(id, utils, signal);
      useRunner.setState((s) => ({ finished: s.finished + 1 }));
    } catch (e) {
      if (!signal.aborted) useRunner.setState((s) => ({ errors: { ...s.errors, [id!]: e instanceof Error ? e.message : String(e) } }));
    }
  }
  useRunner.setState({ ...idle, finished: 0 });
  looping = false;
}

/** Adds games to the queue. `now` puts one first and pauses whatever was running. */
export function startReviews(ids: string[], utils: Utils, now = false) {
  const s = useRunner.getState();
  const fresh = ids.filter((id) => id !== s.id);
  if (now && fresh.length) {
    useRunner.setState({ queue: [...fresh, ...(s.id ? [s.id] : []), ...s.queue.filter((q) => !fresh.includes(q))] });
    abort?.abort();
  } else useRunner.setState({ queue: [...s.queue, ...fresh.filter((id) => !s.queue.includes(id))] });
  void loop(utils);
}
export function stopReviews() {
  useRunner.setState({ queue: [] });
  abort?.abort();
}
