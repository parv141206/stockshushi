"use client";
import { ChevronDown, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";
import { ContextSidebar } from "@/components/shell/app-shell";
import { PuzzleTrainer } from "./puzzle-trainer";
import { THEME_GROUPS } from "./themes";

export function PuzzlePage({ theme }: { theme?: string }) {
  return (
    <>
      <ThemeSidebar theme={theme} />
      <PuzzleTrainer key={theme ?? "mix"} theme={theme} />
    </>
  );
}

const themeHref = (key?: string) => (key ? `/puzzles?theme=${encodeURIComponent(key)}` : "/puzzles");

function ThemeSidebar({ theme }: { theme?: string }) {
  const { data } = api.puzzles.stats.useQuery();
  const home = THEME_GROUPS.find((g) => g.themes.some(([k]) => k === theme))?.title;
  const [open, setOpen] = useState<Record<string, boolean>>({ Tactics: true });
  const active = useRef<HTMLAnchorElement>(null);
  useEffect(() => { if (home) setOpen((o) => ({ ...o, [home]: true })); }, [home]);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [theme, open]);

  const row = (key: string | undefined, label: React.ReactNode, end?: React.ReactNode) => (
    <Link key={key ?? "mix"} ref={key === theme ? active : undefined} href={themeHref(key)} aria-current={key === theme ? "page" : undefined}
      className={cn("h-8 px-3 flex items-center gap-2 rounded-xl text-sm transition-colors", key === theme ? "bg-accent-soft text-ink font-semibold" : "text-ink2 hover:bg-bg hover:text-ink")}>
      <span className="truncate flex items-center gap-2">{label}</span>
      <span className="ml-auto text-xs tabular-nums text-ink3">{end}</span>
    </Link>
  );
  return (
    <ContextSidebar title="Puzzles" width={208}>
      {row(undefined, <><Sparkles className="size-4 text-accent" />Smart mix</>)}
      {!!data?.missed && row("missed", <><RotateCcw className="size-4 text-accent" />Missed puzzles</>, data.missed)}
      {THEME_GROUPS.map((g) => (
        <section key={g.title} className="mt-3">
          <button type="button" aria-expanded={!!open[g.title]} onClick={() => setOpen((o) => ({ ...o, [g.title]: !o[g.title] }))}
            className="w-full h-8 px-3 flex items-center rounded-xl text-xs font-semibold text-ink3 hover:text-ink">
            {g.title}<ChevronDown className={cn("ml-auto size-4 transition-transform", !open[g.title] && "-rotate-90")} />
          </button>
          {open[g.title] && g.themes.map(([key, name]) => {
            const s = data?.themes[key];
            return row(key, <span className="truncate">{name}</span>, s && <span title={`${s.correct} of ${s.n} right`}>{Math.round((100 * s.correct) / s.n)}%</span>);
          })}
        </section>
      ))}
    </ContextSidebar>
  );
}
