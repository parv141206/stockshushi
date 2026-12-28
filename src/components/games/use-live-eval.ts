"use client";
import { useEffect, useState } from "react";
import { analyse } from "@/lib/engine";
import type { EngineResult } from "@/lib/chess/types";
import { useSettings } from "@/lib/use-settings";

export interface Live { result: EngineResult | null; error: string | null }
const NOTHING: Live = { result: null, error: null };

/** Evaluates a position while it is on the board, `lines` moves deep in choice; a new position stops the old search. Null = off. */
export function useLiveEval(fen: string | null, lines: number): Live {
  const depth = Math.max(20, useSettings((s) => s.engineDepth) + 4);
  const [state, setState] = useState<Live>(NOTHING);
  useEffect(() => {
    setState(NOTHING);
    if (!fen) return;
    const ctl = new AbortController();
    const show = (result: EngineResult) => { if (!ctl.signal.aborted) setState({ result, error: null }); };
    // The short wait keeps the engine from starting on every position while an arrow key is held.
    const t = setTimeout(() => {
      analyse(fen, { depth, movetimeMs: 12_000, multiPv: lines, signal: ctl.signal, onUpdate: show }).then(show)
        .catch((e: Error) => { if (!ctl.signal.aborted) setState({ result: null, error: e.message }); });
    }, 120);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [fen, depth, lines]);
  // Never show the numbers of the position before.
  return state.result && state.result.fen !== fen ? NOTHING : state;
}
