"use client";
import { api } from "./trpc";
import { colorScheme, themeVars } from "./themes";
import { useSettings } from "./use-settings";
import type { Settings } from "./settings";

/** Applies at once, then saves. */
export function useSaveSettings() {
  const utils = api.useUtils();
  const m = api.settings.set.useMutation({
    onSuccess: () => { void utils.settings.get.invalidate(); void utils.progress.summary.invalidate(); },
  });
  return (patch: Partial<Settings>) => {
    useSettings.setState(patch);
    const s = useSettings.getState();
    const root = document.documentElement;
    for (const [k, v] of Object.entries(themeVars(s.theme, s.board))) root.style.setProperty(k, v);
    root.style.colorScheme = colorScheme(s.mode);
    m.mutate(patch);
  };
}
