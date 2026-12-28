"use client";
import { create } from "zustand";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

/** Client copy of the settings, seeded by the shell. Change them with `useSaveSettings()`. */
export const useSettings = create<Settings>(() => DEFAULT_SETTINGS);
