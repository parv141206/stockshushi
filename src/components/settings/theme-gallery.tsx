"use client";
import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { colorScheme, THEMES, themeVars } from "@/lib/themes";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";
import { MiniBoard } from "./mini-board";

export function ThemeGallery() {
  const { theme, mode } = useSettings();
  const save = useSaveSettings();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-4 gap-3">
      {THEMES.map((t) => {
        const on = t.id === theme;
        return (
          <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => save({ theme: t.id })}
            // The tile carries its own theme variables, so everything inside is the real thing.
            style={{ ...themeVars(t.id, "theme"), colorScheme: colorScheme(mode) } as CSSProperties}
            className={cn("relative rounded-3xl border-2 bg-bg p-3 text-left transition-transform hover:-translate-y-0.5", on ? "border-accent" : "border-line")}>
            <div className="flex gap-2.5">
              <MiniBoard className="w-[84px] shrink-0" />
              <div className="flex-1 rounded-xl bg-raised border border-line p-2 flex flex-col gap-1.5">
                <span className="h-1.5 w-4/5 rounded-full bg-ink" />
                <span className="h-1.5 w-3/5 rounded-full bg-ink3" />
                <span className="h-1.5 w-full rounded-full bg-line overflow-hidden"><span className="block h-full w-1/2 bg-accent" /></span>
                <span className="mt-auto h-4 rounded-md bg-accent" />
              </div>
            </div>
            <div className="mt-2.5 font-display font-extrabold text-ink">{t.name}</div>
            <div className="text-xs text-ink2">{t.blurb}</div>
            {on && <span className="absolute -top-2 -right-2 grid place-items-center size-6 rounded-full bg-accent text-accent-ink"><Check className="size-4" strokeWidth={3} /></span>}
          </button>
        );
      })}
    </div>
  );
}
