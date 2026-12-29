"use client";
import { create } from "zustand";

/** The big network. Chosen per device, not per account: it takes a 99 MB download and several hundred MB of memory. */
const WASM = "/engine/stockfish-19.wasm";
const BYTES = 99_076_105;
const STORE = "stockfish-19";
const KEY = "stockshushi.engine";

type Kind = "lite" | "full";
interface Choice { kind: Kind; /** 0..1 while downloading. */ progress: number | null; problem: string }
const saved = (): Kind => { try { return localStorage.getItem(KEY) === "full" ? "full" : "lite"; } catch { return "lite"; } };
export const useEngineChoice = create<Choice>(() => ({ kind: typeof window === "undefined" ? "lite" : saved(), progress: null, problem: "" }));

function choose(kind: Kind, problem = "") {
  localStorage.setItem(KEY, kind);
  useEngineChoice.setState({ kind, progress: null, problem });
}
let download: AbortController | null = null;

/** Downloads the full engine if it is not on this device yet, then switches to it. */
export async function switchToFull() {
  if (download) return;
  const ctl = (download = new AbortController());
  useEngineChoice.setState({ progress: 0, problem: "" });
  try {
    const store = await caches.open(STORE);
    if (!(await store.match(WASM))) {
      const res = await fetch(WASM, { signal: ctl.signal, cache: "no-store" });
      if (!res.ok || !res.body) throw new Error(res.status === 404 ? 'The file is missing. Run "pnpm run setup".' : `The server answered ${res.status}.`);
      const parts: BlobPart[] = [];
      let got = 0;
      for (const reader = res.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        useEngineChoice.setState({ progress: Math.min(1, got / BYTES) });
      }
      if (got !== BYTES) throw new Error("The download is incomplete.");
      await store.put(WASM, new Response(new Blob(parts, { type: "application/wasm" }), { headers: { "Content-Type": "application/wasm" } }));
    }
    choose("full");
  } catch (e) {
    choose("lite", ctl.signal.aborted ? "" : `The full engine could not be downloaded. ${(e as Error).message}`);
  } finally { download = null; }
}

/** Back to the small engine. The download is deleted to free the space. */
export function switchToLite() {
  download?.abort();
  choose("lite");
  void caches.delete(STORE);
}

/** The full engine did not start: say so, and carry on with the small one. */
export const fullFailed = () => choose("lite", "The full engine could not start on this device, so the lite one is back.");

/** Worker address of the full engine, which reads its wasm from the stored download. */
export async function fullEngineUrl(): Promise<string> {
  const hit = await (await caches.open(STORE)).match(WASM);
  if (!hit) throw new Error("The full engine is not on this device");
  blob ??= URL.createObjectURL(await hit.blob());
  return `/engine/stockfish-19.js#${encodeURIComponent(blob)}`;
}
let blob: string | null = null;
