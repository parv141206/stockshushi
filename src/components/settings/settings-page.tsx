"use client";
import { Database, Download, Grid2x2, Palette, SlidersHorizontal, Swords, Upload, User, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { ContextSidebar } from "@/components/shell/app-shell";
import { Button, Card, inputClass, Page, Progress, Segmented } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Settings } from "@/lib/settings";
import { switchToFull, switchToLite, useEngineChoice } from "@/lib/engine/choice";
import { play } from "@/lib/sound";
import { BOARDS, PIECES, themeById } from "@/lib/themes";
import { api } from "@/lib/trpc";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import { CoursePicker } from "./course-picker";
import { MiniBoard } from "./mini-board";
import { Range } from "./range";
import { ThemeGallery } from "./theme-gallery";

const SECTIONS = [
  { id: "look", title: "Look", icon: Palette }, { id: "board", title: "Board and pieces", icon: Grid2x2 }, { id: "training", title: "Training", icon: SlidersHorizontal },
  { id: "openings", title: "My openings", icon: Swords }, { id: "accounts", title: "Name and accounts", icon: User }, { id: "data", title: "My data", icon: Database },
];

export function SettingsPage() {
  const s = useSettings();
  const save = useSaveSettings();
  return (
    <Page title="Settings" subtitle="Changes save themselves.">
      <ContextSidebar title="Settings" width={220}>
        <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
          {SECTIONS.map((x) => <a key={x.id} href={`#${x.id}`} className="h-9 px-3 flex items-center gap-3 rounded-xl text-sm font-medium text-ink2 hover:bg-bg hover:text-ink"><x.icon className="size-4" />{x.title}</a>)}
        </nav>
      </ContextSidebar>
      <div className="flex flex-col gap-6">
        <Section id="look" title="Look">
          <Row label="Light or dark"><Segmented label="Light or dark" value={s.mode} onChange={(mode) => save({ mode })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "Same as my computer" }]} /></Row>
          <ThemeGallery />
        </Section>

        <Section id="board" title="Board and pieces">
          <h3 className="font-extrabold">Board</h3>
          <div role="radiogroup" aria-label="Board colours" className="grid grid-cols-7 gap-3">
            {Object.entries({ theme: { name: "From theme", light: themeById(s.theme).boardLight, dark: themeById(s.theme).boardDark }, ...BOARDS }).map(([id, b]) => (
              <Tile key={id} on={s.board === id} label={b.name} onClick={() => save({ board: id })}><MiniBoard light={b.light} dark={b.dark} /></Tile>
            ))}
          </div>
          <h3 className="font-extrabold">Pieces</h3>
          <div role="radiogroup" aria-label="Pieces" className="grid grid-cols-7 gap-3">
            {Object.entries(PIECES).map(([id, name]) => <Tile key={id} on={s.pieces === id} label={name} onClick={() => save({ pieces: id })}><MiniBoard pieces={id} /></Tile>)}
          </div>
          <Row label="Sounds" hint="Moves, captures and small cheers.">
            <Segmented label="Sounds" value={s.sound ? "on" : "off"} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} onChange={(v) => save({ sound: v === "on" })} />
            <Button variant="ghost" size="sm" disabled={!s.sound} onClick={() => play("move")}><Volume2 className="size-4" />Test</Button>
          </Row>
        </Section>

        <Section id="training" title="Training">
          <Row label="My level" hint="Your chess.com rating, roughly. Opponents and opening replies are matched to it."><div className="w-96"><Range label="My level" min={400} max={2400} step={50} value={s.elo} onCommit={(elo) => save({ elo })} /></div></Row>
          <Row label="Puzzle rating" hint="Moves with every puzzle. Set it by hand if they feel too easy or too hard."><div className="w-96"><Range label="Puzzle rating" min={400} max={2800} step={25} value={s.puzzleRating} onCommit={(puzzleRating) => save({ puzzleRating, puzzleSetup: true, placement: 0 })} /></div></Row>
          <Row label="Daily goal" hint="A puzzle is 5 XP, a finished unit 15, a game 15."><div className="w-96"><Range label="Daily goal" min={10} max={200} step={10} value={s.dailyXp} format={(v) => `${v} XP`} onCommit={(dailyXp) => save({ dailyXp })} /></div></Row>
          <EngineRow />
          <Row label="Engine depth" hint="Deeper is more exact and slower. 14 is plenty below 2000."><div className="w-96"><Range label="Engine depth" min={8} max={24} step={1} value={s.engineDepth} onCommit={(engineDepth) => save({ engineDepth })} /></div></Row>
        </Section>

        <Section id="openings" title="My openings">
          <p className="text-ink2 -mt-2">Two or three at a time work best. Progress is kept when you switch one off.</p>
          <CoursePicker value={s.activeCourses} onChange={(activeCourses) => save({ activeCourses })} />
        </Section>

        <Section id="accounts" title="Name and accounts">
          <Row label="Name"><Text k="name" label="Name" placeholder="What should Shushi call you?" max={40} /></Row>
          <Row label="chess.com username" hint="Used to fetch your public games. No password needed."><Text k="chesscomUser" label="chess.com username" placeholder="Add it when you have one" max={60} /></Row>
          <Row label="Lichess username"><Text k="lichessUser" label="Lichess username" placeholder="Optional" max={60} /></Row>
        </Section>

        <DataSection />
      </div>
    </Page>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <Card id={id} className="scroll-mt-6 flex flex-col gap-5 p-6"><h2 className="text-xl font-black">{title}</h2>{children}</Card>;
}
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="flex items-center gap-6 min-h-10"><div className="flex-1 min-w-0"><div className="font-semibold">{label}</div>{hint && <div className="text-sm text-ink2">{hint}</div>}</div><div className="flex items-center gap-2 shrink-0">{children}</div></div>;
}
function EngineRow() {
  const { kind, progress, problem } = useEngineChoice();
  return (
    <div className="flex flex-col gap-2">
      <Row label="Engine on this device" hint="Full judges more exactly. It is a 99 MB download, uses about 1 GB of memory and makes reviews slower. For laptops.">
        {progress !== null && <><Progress value={progress} className="w-32" label="Download" /><span className="w-10 text-sm text-ink2 tabular-nums">{Math.round(progress * 100)}%</span></>}
        <Segmented label="Engine on this device" value={progress !== null ? "full" : kind} onChange={(v) => (v === "full" ? void switchToFull() : switchToLite())} options={[{ value: "lite", label: "Lite" }, { value: "full", label: "Full" }]} />
      </Row>
      {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
    </div>
  );
}
function Tile({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={cn("rounded-2xl border-2 p-1.5 text-sm font-semibold", on ? "border-accent bg-accent-soft" : "border-line hover:border-ink3 text-ink2")}>
      {children}<span className="block pt-1 truncate">{label}</span>
    </button>
  );
}
function Text({ k, label, placeholder, max }: { k: "name" | "chesscomUser" | "lichessUser"; label: string; placeholder: string; max: number }) {
  const value = useSettings((s: Settings) => s[k]);
  const save = useSaveSettings();
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => { if (v.trim() !== value) save({ [k]: v.trim() }); };
  return <input aria-label={label} className={cn(inputClass, "w-72")} value={v} maxLength={max} placeholder={placeholder} autoComplete="off" spellCheck={false} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}

type BackupFile = { app: string; exportedAt: number; tables: Record<string, unknown[]> };

function DataSection() {
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [problem, setProblem] = useState("");
  const backup = api.progress.backup.useMutation({
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `stockshushi-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (e) => setProblem(`The backup could not be made. ${e.message}`),
  });
  const restore = api.progress.restore.useMutation({
    onSuccess: () => location.reload(),
    onError: () => { setPending(null); setProblem("This file is damaged or from another version. Nothing was changed."); },
  });
  const pick = async (f?: File) => {
    setProblem("");
    if (!f) return;
    try {
      const b = JSON.parse(await f.text()) as BackupFile;
      if (b.app !== "stockshushi" || !b.tables) throw new Error();
      setPending(b);
    } catch { setProblem("That is not a StockShushi backup."); }
  };
  const n = (k: string) => pending?.tables[k]?.length ?? 0;
  return (
    <Section id="data" title="My data">
      <p className="text-ink2 -mt-2">Save a copy of all your progress now and then, or load one from another machine.</p>
      <div className="flex gap-3">
        <Button variant="secondary" disabled={backup.isPending} onClick={() => { setProblem(""); backup.mutate(); }}><Download className="size-4" />Save a backup</Button>
        <Button variant="secondary" onClick={() => file.current?.click()}><Upload className="size-4" />Load a backup</Button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {problem && <p role="alert" className="text-bad font-semibold">{problem}</p>}
      {pending && (
        <div role="alertdialog" aria-label="Load this backup?" className="rounded-3xl border-2 border-warn bg-warn-soft p-4 flex flex-col gap-3">
          <ShushiSays mood="wow" size={64}>
            <b>This replaces everything you have now.</b> The backup is from {new Date(pending.exportedAt).toLocaleString()} and holds {n("games")} games, {n("openingCards")} opening cards, {n("mistakes")} mistakes and {n("puzzleAttempts")} puzzle attempts.
          </ShushiSays>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setPending(null)}>Keep what I have</Button>
            <Button variant="bad" disabled={restore.isPending} onClick={() => restore.mutate(pending as never)}>{restore.isPending ? "Loading..." : "Replace with backup"}</Button>
          </div>
        </div>
      )}
    </Section>
  );
}
