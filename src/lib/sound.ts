"use client";
import { useSettings } from "./use-settings";

export type Sound = "move" | "capture" | "check" | "checkmate" | "confirmation" | "error" | "victory" | "defeat" | "draw" | "genericnotify";
const cache = new Map<Sound, HTMLAudioElement>();

export function play(name: Sound) {
  if (typeof window === "undefined" || !useSettings.getState().sound) return;
  let a = cache.get(name);
  if (!a) cache.set(name, (a = new Audio(`/sounds/${name}.mp3`)));
  a.currentTime = 0;
  a.volume = 0.6;
  // Browsers refuse audio before the first click; silence is fine then.
  void a.play().catch(() => undefined);
}
/** Pick the sound from the SAN of the move just played. */
export const playMove = (san: string) => play(san.includes("#") ? "checkmate" : san.includes("+") ? "check" : san.includes("x") ? "capture" : "move");
