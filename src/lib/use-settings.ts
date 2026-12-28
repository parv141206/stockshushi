"use client";
import { useSyncExternalStore } from "react";
import { createStore } from "zustand/vanilla";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

const store = createStore<Settings>(() => DEFAULT_SETTINGS);

function useSettingsHook(): Settings;
function useSettingsHook<T>(select: (s: Settings) => T): T;
function useSettingsHook<T>(select?: (s: Settings) => T) {
  const get = () => (select ? select(store.getState()) : store.getState());
  // zustand's own hook shows the initial (default) state while hydrating. The shell seeds the store before any
  // page renders, so the current state is right for that first render too.
  return useSyncExternalStore(store.subscribe, get, get);
}

/** Client copy of the settings, seeded by the shell. Change them with `useSaveSettings()`. */
export const useSettings = Object.assign(useSettingsHook, { getState: store.getState, setState: store.setState });
