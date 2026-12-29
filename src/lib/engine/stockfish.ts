import { Chess } from "chess.js";
import type { EngineLine, EngineResult } from "@/lib/chess/types";
import { fullEngineUrl, fullFailed, useEngineChoice } from "./choice";
import type { AnalyseOptions } from "./index";

/** A search with no movetime still ends here, so one odd position can never block the queue for good. */
const DEFAULT_CAP_MS = 60_000;
/** How long the engine may take to answer "stop" (or to start up) before we replace it. */
const STOP_GRACE_MS = 3_000;
const START_GRACE_MS = 20_000;
const CACHE_SIZE = 300;

const cache = new Map<string, EngineResult>();
/** Once the threaded build has failed to start, stay on the single-threaded one. */
let singleOnly = false;

const isFull = () => useEngineChoice.getState().kind === "full";
const abortError = () => new DOMException("Analysis aborted", "AbortError");

/** One worker with its own queue: searches run one at a time, in the order they were asked for. */
class Engine {
  private worker: Promise<Worker> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private readonly threads: number) {}

  analyse(fen: string, opts: AnalyseOptions = {}): Promise<EngineResult> {
    const job = this.queue.then(() => this.run(fen, opts));
    this.queue = job.catch(() => {});
    const { signal } = opts;
    if (!signal) return job;
    // Reject at once, also for a job still waiting its turn. The queue itself waits until the engine has really stopped.
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(abortError());
      if (signal.aborted) onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      job.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  }

  close() {
    void this.queue.then(async () => (await this.worker?.catch(() => null))?.terminate());
  }

  private async run(fen: string, opts: AnalyseOptions): Promise<EngineResult> {
    if (opts.signal?.aborted) throw abortError();
    const depth = opts.depth ?? 14;
    const legal = new Chess(fen).moves().length; // also throws on a broken FEN, which could crash the engine
    if (legal === 0) return { fen, depth: 0, lines: [] };
    const multiPv = Math.min(Math.max(1, opts.multiPv ?? 1), legal);

    const key = `${useEngineChoice.getState().kind}|${fen}|${depth}|${multiPv}`;
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      opts.onUpdate?.(hit);
      return hit;
    }

    let result: EngineResult;
    try {
      result = await this.search(fen, depth, multiPv, opts);
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      result = await this.search(fen, depth, multiPv, opts); // crashed: once more on a fresh worker
    }
    // Searches cut short by the clock are not cached, a later call may have more time.
    if (result.depth >= depth || result.lines[0]?.mate != null) {
      cache.set(key, result);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
    }
    return result;
  }

  private async search(fen: string, depth: number, multiPv: number, opts: AnalyseOptions) {
    try {
      this.worker ??= start(this.threads);
      return await search(await this.worker, fen, depth, multiPv, opts);
    } catch (e) {
      // After a clean abort the worker is fine. After anything else it has been terminated or never started.
      if (!(e instanceof DOMException && e.name === "AbortError")) this.worker = null;
      throw e;
    }
  }
}

// Leave cores free for the UI and Maia.
const cores = () => navigator.hardwareConcurrency || 2;
let shared: Engine | null = null;
// A changed engine choice only counts for a fresh worker.
useEngineChoice.subscribe((now, old) => {
  if (now.kind === old.kind) return;
  shared?.close();
  shared = null;
});

export function analyse(fen: string, opts?: AnalyseOptions): Promise<EngineResult> {
  shared ??= new Engine(Math.min(4, Math.max(1, cores() - 1)));
  return shared.analyse(fen, opts);
}

/**
 * Many positions at once, for game reviews. Several one-thread engines sharing out the positions took 34 s for a game that
 * one four-thread engine needed 84 s for (busy laptop, depth 14), and the shared engine stays free for the board.
 * The full engine takes about 800 MB a piece, so there it is one engine with several threads.
 * `onResult` gets results in the order of `fens`.
 */
export async function analyseAll(
  fens: string[],
  opts: Omit<AnalyseOptions, "onUpdate">,
  onResult: (r: EngineResult, index: number) => void | Promise<void>,
): Promise<void> {
  const half = Math.max(1, Math.floor(cores() / 2));
  const size = isFull() ? 1 : Math.min(4, half, fens.length);
  const threads = isFull() ? Math.min(6, half) : 1;
  const pool = Array.from({ length: size }, () => new Engine(threads));
  const stop = new AbortController(); // one failure ends the other searches too
  const signal = opts.signal ? AbortSignal.any([opts.signal, stop.signal]) : stop.signal;
  const jobs = fens.map((fen, i) => pool[i % size]!.analyse(fen, { ...opts, signal }));
  for (const j of jobs) j.catch(() => {}); // the first failure is thrown below, the rest are just the clean-up
  try {
    for (const [i, j] of jobs.entries()) await onResult(await j, i);
  } finally {
    stop.abort();
    for (const engine of pool) engine.close();
  }
}

function search(w: Worker, fen: string, depth: number, multiPv: number, opts: AnalyseOptions): Promise<EngineResult> {
  const { signal, onUpdate, movetimeMs = DEFAULT_CAP_MS } = opts;
  const flip = fen.split(" ")[1] === "b" ? -1 : 1;
  let lines: (EngineLine | undefined)[] = [];
  let done: EngineLine[] = [];

  return new Promise((resolve, reject) => {
    let grace: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      w.postMessage("stop");
      grace ??= setTimeout(() => crash("Stockfish stopped responding"), STOP_GRACE_MS);
    };
    // The engine watches movetime itself; this only matters if it hangs.
    const cap = setTimeout(stop, movetimeMs + 1_000);
    const cleanup = () => {
      clearTimeout(cap);
      clearTimeout(grace);
      signal?.removeEventListener("abort", stop);
      w.onmessage = w.onerror = null;
    };
    const crash = (message: string) => {
      cleanup();
      w.terminate();
      reject(new Error(message));
    };

    w.onerror = (e) => {
      e.preventDefault?.();
      crash(e.message || "Stockfish crashed");
    };
    w.onmessage = ({ data }) => {
      if (typeof data !== "string") return;
      if (data.startsWith("bestmove")) {
        cleanup();
        if (signal?.aborted) return reject(abortError());
        const out = done.length ? done : lines.filter((l) => l !== undefined);
        if (!out.length) return reject(new Error("Stockfish returned no line"));
        resolve({ fen, depth: out[0]!.depth, lines: out });
        return;
      }
      const line = parseInfo(data, flip);
      if (!line) return;
      lines[line.multipv - 1] = line;
      if (line.multipv !== multiPv) return;
      // Publish only full sets from one depth. A search stopped halfway mixes depths and can repeat a move.
      const set = lines.filter((l) => l?.depth === line.depth) as EngineLine[];
      if (set.length === multiPv) {
        done = set;
        lines = [];
        if (!signal?.aborted) onUpdate?.({ fen, depth: line.depth, lines: set });
      }
    };
    signal?.addEventListener("abort", stop, { once: true });
    w.postMessage(`setoption name MultiPV value ${multiPv}`);
    w.postMessage(`position fen ${fen}`);
    w.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
    if (signal?.aborted) stop(); // aborted while the engine was starting
  });
}

/** "info depth 14 ... multipv 1 score cp 31 ... pv e2e4 e7e5" to a line in White's view. */
export function parseInfo(text: string, flip: 1 | -1): EngineLine | null {
  const m = /^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/.exec(text);
  if (!m || / (lower|upper)bound /.test(text)) return null;
  const value = Number(m[4]) * flip || 0; // "|| 0" turns -0 into 0
  return {
    depth: Number(m[1]),
    multipv: Number(m[2]),
    cp: m[3] === "cp" ? value : null,
    mate: m[3] === "mate" ? value : null,
    pv: m[5]!.trim().split(/\s+/),
  };
}

async function start(threads: number): Promise<Worker> {
  if (isFull()) {
    try {
      return await boot(await fullEngineUrl(), threads, 64);
    } catch {
      fullFailed();
      cache.clear();
    }
  }
  if (threads > 1 && globalThis.crossOriginIsolated && !singleOnly) {
    try {
      return await boot("/engine/stockfish-19-lite.js", threads, 64);
    } catch {
      singleOnly = true;
    }
  }
  return boot("/engine/stockfish-19-lite-single.js", 1, 32);
}

function boot(url: string, threads: number, hashMb: number): Promise<Worker> {
  const w = new Worker(url);
  return new Promise((resolve, reject) => {
    const fail = (message: string) => {
      clearTimeout(timer);
      w.terminate();
      reject(new Error(`${message}. Run "pnpm run setup" if the engine files are missing.`));
    };
    const timer = setTimeout(() => fail("Stockfish did not start"), START_GRACE_MS);
    w.onerror = (e) => {
      e.preventDefault?.();
      fail("Stockfish could not be loaded");
    };
    w.onmessage = ({ data }) => {
      if (data === "uciok") {
        if (threads > 1) w.postMessage(`setoption name Threads value ${threads}`);
        w.postMessage(`setoption name Hash value ${hashMb}`);
        w.postMessage("isready");
      } else if (data === "readyok") {
        clearTimeout(timer);
        w.onmessage = w.onerror = null;
        resolve(w);
      }
    };
    w.postMessage("uci");
  });
}
