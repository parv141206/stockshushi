import { z } from "zod";

export const settingsSchema = z.object({
  name: z.string().max(40),
  chesscomUser: z.string().max(60),
  lichessUser: z.string().max(60),
  /** chess.com-style rating the user considers themselves to be. */
  elo: z.number().int().min(400).max(2800),
  /** Internal puzzle rating, Lichess puzzle scale. */
  puzzleRating: z.number().int().min(400).max(3200),
  dailyXp: z.number().int().min(10).max(500),
  theme: z.string(),
  mode: z.enum(["light", "dark", "system"]),
  board: z.string(),
  pieces: z.string(),
  sound: z.boolean(),
  engineDepth: z.number().int().min(8).max(24),
  /** Slugs of courses on the user's path. */
  activeCourses: z.array(z.string()),
  /** False until the welcome page is finished or skipped. */
  onboarded: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  name: "",
  chesscomUser: "",
  lichessUser: "",
  elo: 1300,
  puzzleRating: 1500,
  dailyXp: 60,
  theme: "sushi-bar",
  mode: "light",
  board: "theme",
  pieces: "shushi",
  sound: true,
  engineDepth: 14,
  activeCourses: ["london", "caro-kann", "kings-indian"],
  onboarded: false,
};

/** Lichess ratings run higher than chess.com ones around club level. Rough, but only used to pick a band. */
export function lichessBand(elo: number) {
  const est = elo + (elo < 1600 ? 250 : elo < 2000 ? 150 : 75);
  return est < 1400 ? 1200 : est < 1600 ? 1400 : est < 1800 ? 1600 : est < 2000 ? 1800 : 2000;
}
