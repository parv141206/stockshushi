"use client";
import { useEffect, useState } from "react";
import { analyse } from "@/lib/engine";
import type { EngineResult } from "@/lib/chess/types";
import { useSettings } from "@/lib/use-settings";

/** Evaluates a position while it is on the board; a new position stops the old search. Null = off. */
export function useLiveEval(fen: string | null): { result: EngineResult | null; error: string | null } {
  const depth = useSettings((s) => s.engineDepth);
  const [state, setState] = useState<{ result: EngineResult | null; error: string | null }>({ result: null, error: null });
  useEffect(() => {
    if (!fen) return;
    const ctl = new AbortController();
    setState({ result: null, error: null });
    const show = (result: EngineResult) => { if (!ctl.signal.aborted) setState({ result, error: null }); };
    analyse(fen, { depth: depth + 2, movetimeMs: 8000, multiPv: 2, signal: ctl.signal, onUpdate: show }).then(show)
      .catch((e: Error) => { if (!ctl.signal.aborted) setState({ result: null, error: e.message }); });
    return () => ctl.abort();
  }, [fen, depth]);
  // Never show the numbers of the position before.
  return state.result && state.result.fen !== fen ? { result: null, error: null } : state;
}
