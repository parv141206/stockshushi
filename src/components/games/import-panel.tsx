"use client";
import { ClipboardPaste, History, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, inputClass, Segmented } from "@/components/ui";
import type { Color } from "@/lib/chess/types";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";

type Source = "chesscom" | "lichess";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Username, sync, older games and pasted PGNs. */
export function ImportPanel() {
  const utils = api.useUtils();
  const save = useSaveSettings();
  const chesscomUser = useSettings((s) => s.chesscomUser);
  const lichessUser = useSettings((s) => s.lichessUser);
  const [source, setSource] = useState<Source>(!chesscomUser && lichessUser ? "lichess" : "chesscom");
  const [draft, setDraft] = useState<string | null>(null);
  const [cursors, setCursors] = useState<Partial<Record<Source, string | null>>>({});
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pasting, setPasting] = useState(false);
  const saved = source === "chesscom" ? chesscomUser : lichessUser;
  const site = source === "chesscom" ? "chess.com" : "Lichess";
  const name = (draft ?? saved).trim();

  const sync = api.games.sync.useMutation({
    onSuccess: (r, v) => {
      if (name !== saved) save(source === "chesscom" ? { chesscomUser: name } : { lichessUser: name });
      setDraft(null);
      // A normal sync looks at the newest months; it must not rewind how far back we already went.
      setCursors((c) => ({ ...c, [source]: v.older || c[source] === undefined ? r.cursor : c[source] }));
      setNote({
        text: r.added ? `Got ${plural(r.added, "new game")}.`
          : v.older ? (r.cursor ? "Nothing new in that stretch. There is more further back." : "That is everything there is.")
          : r.found ? `Nothing new yet. ${source === "chesscom" ? "chess.com can take a few hours to hand over fresh games, so try again later." : "Play one and come back."}`
          : `No standard games on ${site} yet. ${source === "chesscom" ? "Just finished one? chess.com can take a few hours to share it." : "Play one and come back."}`,
      });
      void utils.games.list.invalidate();
    },
    onError: (e) => setNote({ text: e.message, bad: true }),
  });
  const run = (older: boolean) => { setNote(null); sync.mutate({ source, older, user: name, cursor: older ? (cursors[source] ?? undefined) : undefined }); };

  return (
    <Card className="p-4">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name && !sync.isPending) run(false); }}>
        <Segmented label="Where from" value={source} onChange={(s) => { setSource(s); setDraft(null); setNote(null); }} options={[{ value: "chesscom", label: "chess.com" }, { value: "lichess", label: "Lichess" }]} />
        <input aria-label={`Your ${site} username`} placeholder="Username" className={cn(inputClass, "flex-1 w-0 min-w-20 max-w-60")} value={draft ?? saved} maxLength={60} spellCheck={false} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" disabled={!name || sync.isPending}><RefreshCw className={cn("size-4", sync.isPending && "animate-spin")} />{sync.isPending ? "Fetching..." : "Get my games"}</Button>
        <Button variant="ghost" disabled={!saved || name !== saved || sync.isPending || cursors[source] === null} onClick={() => run(true)}><History className="size-4" />Older games</Button>
        <Button variant="ghost" className="ml-auto" aria-expanded={pasting} onClick={() => setPasting((p) => !p)}><ClipboardPaste className="size-4" />Import PGN</Button>
      </form>
      {note && <p role="status" className={cn("mt-3 text-sm", note.bad ? "text-bad" : "text-ink2")}>{note.text}</p>}
      {pasting && <PastePgn onDone={(text) => { setPasting(false); setNote({ text }); }} />}
    </Card>
  );
}

function PastePgn({ onDone }: { onDone: (text: string) => void }) {
  const utils = api.useUtils();
  const router = useRouter();
  const [text, setText] = useState("");
  const [ask, setAsk] = useState<{ white: string; black: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soFar, setSoFar] = useState(0);
  const send = api.games.importPgn.useMutation({
    onSuccess: (r) => {
      void utils.games.list.invalidate();
      const added = soFar + r.added;
      setSoFar(added);
      if (r.ask.length) return setAsk(r.ask);
      if (!added && !r.known) return setError(r.firstError ?? "I did not find a game in there.");
      if (r.id && added === 1 && !r.bad) return router.push(`/games/${r.id}`);
      onDone([added ? `Added ${plural(added, "game")}.` : "I already had that.", r.bad ? `${plural(r.bad, "game")} could not be read. ${r.firstError}` : ""].join(" ").trim());
    },
    onError: (e) => setError(e.message),
  });
  const go = (who: { me?: string; myColor?: Color } = {}) => { setError(null); setAsk(null); send.mutate({ pgn: text, ...who }); };

  // One name in most of the games is almost surely the user, so offer names by how often they appear.
  const names = new Map<string, number>();
  for (const g of ask ?? []) for (const n of [g.white, g.black]) if (n !== "?") names.set(n, (names.get(n) ?? 0) + 1);
  const top = [...names].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const one = ask?.length === 1 ? ask[0]! : null;

  return (
    <div className="mt-4 border-t border-line pt-4">
      <textarea aria-label="PGN" autoFocus value={text} onChange={(e) => { setText(e.target.value); setAsk(null); setError(null); setSoFar(0); }} spellCheck={false}
        placeholder={"Paste one game or many here, from chess.com or anywhere else.\n\n1. e4 c6 2. d4 d5 ..."} className="h-36 w-full resize-none rounded-xl border border-line bg-panel p-3 font-mono text-sm placeholder:text-ink3 focus:border-accent focus:outline-none" />
      {ask ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="font-semibold">{one ? "Which side were you?" : "Which player are you?"}</span>
          {one ? <>
            <Button size="sm" variant="secondary" onClick={() => go({ myColor: "white" })}>White{one.white !== "?" && ` (${one.white})`}</Button>
            <Button size="sm" variant="secondary" onClick={() => go({ myColor: "black" })}>Black{one.black !== "?" && ` (${one.black})`}</Button>
          </> : <>
            {top.map(([n, k]) => <Button key={n} size="sm" variant="secondary" onClick={() => go({ me: n })}>{n} <span className="text-ink2 font-semibold">{plural(k, "game")}</span></Button>)}
            <Button size="sm" variant="ghost" onClick={() => go({ myColor: "white" })}>White in all</Button>
            <Button size="sm" variant="ghost" onClick={() => go({ myColor: "black" })}>Black in all</Button>
          </>}
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-3">
          <Button size="sm" disabled={!text.trim() || send.isPending} onClick={() => go()}>{send.isPending ? "Reading..." : "Add games"}</Button>
          <label className="text-sm font-semibold text-ink2 cursor-pointer hover:text-ink focus-within:underline">Or choose a file
            <input type="file" accept=".pgn,.txt,text/plain" className="sr-only" onChange={(e) => { void e.target.files?.[0]?.text().then((t) => { setText(t); setError(null); setSoFar(0); }); e.target.value = ""; }} />
          </label>
          {error && <span role="alert" className="text-sm text-bad">{error}</span>}
        </div>
      )}
    </div>
  );
}
