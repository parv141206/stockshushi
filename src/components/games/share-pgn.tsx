"use client";
import { Check, Copy, Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, inputClass, Spinner } from "@/components/ui";
import { api } from "@/lib/trpc";

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-chess-pgn" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game";
export const pgnName = (white: string, black: string, at: number) => `${slug(white)}-vs-${slug(black)}-${new Date(at).toISOString().slice(0, 10)}.pgn`;

/** FEN and PGN of one game, to copy or to save as a file. */
export function SharePgn({ game, fen, onClose }: { game: { id: string; white: string; black: string; playedAt: number }; fen: string; onClose: () => void }) {
  const { mutate, data, error } = api.games.exportPgn.useMutation();
  const [copied, setCopied] = useState<"" | "fen" | "pgn" | "no">("");
  useEffect(() => mutate({ ids: [game.id] }), [mutate, game.id]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [onClose]);
  const copy = (what: "fen" | "pgn", text: string) => navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(""), 1600); }, () => setCopied("no"));
  const icon = (what: string) => (copied === what ? <Check className="size-4" /> : <Copy className="size-4" />);
  return (
    <div className="fixed inset-0 z-30 bg-black/35 grid place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Export game" className="w-[560px] rounded-3xl bg-raised border border-line shadow-lift p-6 flex flex-col gap-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center"><h2 className="text-xl font-black">Export game</h2><Button variant="ghost" size="sm" className="ml-auto px-2" aria-label="Close" onClick={onClose}><X className="size-4" /></Button></div>
        <label className="text-sm font-semibold text-ink2">Position on the board (FEN)
          <span className="mt-1.5 flex gap-2"><input readOnly value={fen} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} /><Button variant="secondary" aria-label="Copy FEN" onClick={() => void copy("fen", fen)}>{icon("fen")}</Button></span>
        </label>
        <label className="text-sm font-semibold text-ink2">Game (PGN)
          {data ? <textarea readOnly value={data.pgn} onFocus={(e) => e.target.select()} spellCheck={false} className="mt-1.5 h-60 w-full resize-none rounded-xl border border-line bg-panel p-3 font-mono text-xs text-ink focus:border-accent focus:outline-none" />
            : <span className="mt-1.5 h-60 grid place-items-center">{error ? <span className="text-bad">{error.message}</span> : <Spinner label="Writing the PGN" />}</span>}
        </label>
        {copied === "no" && <p role="alert" className="text-sm text-bad -mt-2">The browser did not allow copying. Select the text and copy it yourself.</p>}
        <div className="flex gap-2">
          <Button className="flex-1" disabled={!data} onClick={() => void copy("pgn", data!.pgn)}>{icon("pgn")}{copied === "pgn" ? "Copied" : "Copy PGN"}</Button>
          <Button className="flex-1" variant="secondary" disabled={!data} onClick={() => download(pgnName(game.white, game.black, game.playedAt), data!.pgn)}><Download className="size-4" />Download</Button>
        </div>
      </div>
    </div>
  );
}
