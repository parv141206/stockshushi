"use client";
import { Flame, LogOut, PanelLeft, Search, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import type { Settings } from "@/lib/settings";
import { api } from "@/lib/trpc";
import { useSettings } from "@/lib/use-settings";
import { Shushi } from "@/components/mascot/shushi";
import { NAV, SETTINGS_NAV, type NavItem } from "./nav";

const SLOT = "context-sidebar-slot";
const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

export function AppShell({ initialSettings, canLogOut, children }: { initialSettings: Settings; canLogOut?: boolean; children: React.ReactNode }) {
  const seeded = useRef(false);
  if (!seeded.current) { seeded.current = true; useSettings.setState(initialSettings); }
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);
  const { data: sum } = api.progress.summary.useQuery();

  useEffect(() => setCollapsed(localStorage.getItem("sidebar") === "1"), []);
  const toggle = () => setCollapsed((c) => { localStorage.setItem("sidebar", c ? "0" : "1"); return !c; });
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const row = (item: NavItem) => {
    const active = isActive(item.href, path);
    const n = item.badge ? sum?.[item.badge] ?? 0 : 0;
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} aria-label={item.label} title={collapsed ? item.label : undefined}
        className={cn("relative h-9 flex items-center gap-3 rounded-xl text-sm font-medium transition-colors", collapsed ? "justify-center" : "px-3", active ? "bg-accent-soft text-ink font-semibold" : "text-ink2 hover:bg-bg hover:text-ink")}>
        <item.icon className={cn("size-[18px] shrink-0", active && "text-accent")} strokeWidth={2} />
        {!collapsed && <span className="truncate">{item.label}</span>}
        {n > 0 && (collapsed ? <span className="absolute top-1.5 right-2 size-2 rounded-full bg-accent" /> : <span className="ml-auto rounded-full bg-accent text-accent-ink text-[11px] font-bold px-1.5 min-w-5 h-5 grid place-items-center tabular-nums">{n > 99 ? "99+" : n}</span>)}
      </Link>
    );
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-2 focus:left-2 focus:bg-raised focus:rounded-xl focus:px-3 focus:py-2">Skip to content</a>
      <aside aria-label="Navigation" className={cn("shrink-0 bg-panel border-r border-line flex flex-col min-h-0 transition-[width] duration-200", collapsed ? "w-[68px]" : "w-[228px]")}>
        <div className={cn("h-16 shrink-0 flex items-center gap-2.5", collapsed ? "justify-center" : "px-4")}>
          <Link href="/" className="flex items-center gap-2.5" aria-label="StockShushi home">
            <Shushi size={38} />
            {!collapsed && <span className="font-display font-black text-lg tracking-tight">StockShushi</span>}
          </Link>
        </div>
        <div className="px-3">
          <button type="button" onClick={() => setPalette(true)} aria-label="Go to" className={cn("w-full h-9 flex items-center gap-3 rounded-xl text-sm text-ink2 border border-line bg-raised hover:border-ink3", collapsed ? "justify-center" : "px-3")}>
            <Search className="size-4" />{!collapsed && <><span>Go to...</span><kbd className="ml-auto text-[11px] text-ink3 font-sans">Ctrl K</kbd></>}
          </button>
        </div>
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
          {NAV.map((g) => (
            <div key={g.title} className="mt-4">
              {collapsed ? <div className="h-px bg-line mx-2 mb-2" /> : <div className="px-3 pb-1 text-xs font-semibold text-ink3">{g.title}</div>}
              <div className="flex flex-col gap-0.5">{g.items.map(row)}</div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-line p-3 flex flex-col gap-1">
          <div className={cn("flex text-sm font-bold", collapsed ? "flex-col items-center gap-1" : "items-center gap-4 px-3 h-8")}>
            <span className="inline-flex items-center gap-1" title="Day streak"><Flame className={cn("size-4", sum?.streak ? "text-accent" : "text-ink3")} fill={sum?.streak ? "currentColor" : "none"} />{sum?.streak ?? 0}</span>
            <span className="inline-flex items-center gap-1 tabular-nums" title="XP today / daily goal"><Zap className="size-4 text-warn" fill="currentColor" />{sum?.todayXp ?? 0}{!collapsed && <span className="text-ink3 font-medium">/ {sum?.dailyXp ?? 60}</span>}</span>
          </div>
          {row(SETTINGS_NAV)}
          {canLogOut && (
            <button type="button" aria-label="Log out" title={collapsed ? "Log out" : undefined} onClick={() => void fetch("/api/auth", { method: "DELETE" }).then(() => location.assign("/"))} className={cn("h-9 flex items-center gap-3 rounded-xl text-sm text-ink2 hover:bg-bg", collapsed ? "justify-center" : "px-3")}>
              <LogOut className="size-[18px]" />{!collapsed && "Log out"}
            </button>
          )}
          <button type="button" onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className={cn("h-9 flex items-center gap-3 rounded-xl text-sm text-ink2 hover:bg-bg", collapsed ? "justify-center" : "px-3")}>
            <PanelLeft className="size-[18px]" />{!collapsed && "Collapse"}
          </button>
        </div>
      </aside>
      {/* Second level: pages fill it with <ContextSidebar>. Empty = takes no space. */}
      <div id={SLOT} className="contents" />
      <main id="main" tabIndex={-1} className="flex-1 min-w-0 overflow-y-auto focus:outline-none">{children}</main>
      {palette && <Palette onClose={() => setPalette(false)} />}
    </div>
  );
}

/** Second-level sidebar (units of a course, puzzle themes, moves of a game...). Render it anywhere in a page. */
export function ContextSidebar({ title, children, width = 260 }: { title: React.ReactNode; children: React.ReactNode; width?: number }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById(SLOT)), []);
  if (!slot) return null;
  return createPortal(
    <aside style={{ width }} className="shrink-0 border-r border-line bg-panel/60 flex flex-col min-h-0">
      <div className="h-16 shrink-0 flex items-center px-4 font-display font-extrabold">{title}</div>
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-4">{children}</div>
    </aside>,
    slot,
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const items = useMemo(() => [...NAV.flatMap((g) => g.items), SETTINGS_NAV].filter((x) => x.label.toLowerCase().includes(q.toLowerCase())), [q]);
  const go = (href?: string) => { if (href) { router.push(href); onClose(); } };
  return (
    <div className="fixed inset-0 z-50 bg-black/35 flex justify-center pt-[16vh]" onClick={onClose}>
      <div role="dialog" aria-label="Go to page" className="w-[480px] h-fit rounded-3xl bg-raised border border-line shadow-lift p-2" onClick={(e) => e.stopPropagation()}>
        <input autoFocus value={q} placeholder="Where to?" aria-label="Search pages" onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); }
            if (e.key === "Enter") go(items[i]?.href);
          }}
          className="w-full h-11 px-4 bg-transparent text-base placeholder:text-ink3 focus:outline-none" />
        <div className="max-h-80 overflow-y-auto">
          {items.map((x, k) => (
            <button key={x.href} type="button" onMouseEnter={() => setI(k)} onClick={() => go(x.href)} className={cn("w-full h-10 px-4 flex items-center gap-3 rounded-xl text-left", k === i && "bg-accent-soft")}><x.icon className="size-4 text-ink2" />{x.label}</button>
          ))}
          {!items.length && <p className="px-4 py-3 text-ink3">Nothing by that name.</p>}
        </div>
      </div>
    </div>
  );
}
