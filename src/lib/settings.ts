import { z } from "zod";

/** Rating step for each placement puzzle, first to last. */
export const PLACEMENT_K = [320, 260, 210, 170, 140, 115, 95, 75, 60, 45];
const PLACEMENT_K_MAX = PLACEMENT_K.length;

export const settingsSchema = z.object({
  name: z.string().max(40),
  chesscomUser: z.string().max(60),
  lichessUser: z.string().max(60),
  /** chess.com-style rating the user considers themselves to be. */
  elo: z.number().int().min(400).max(2800),
  /** Internal puzzle rating, Lichess puzzle scale. */
  puzzleRating: z.number().int().min(400).max(3200),
  /** The user has picked where puzzles start. */
  puzzleSetup: z.boolean(),
  /** Placement puzzles left. While it is above 0 the rating moves in big steps. */
  placement: z.number().int().min(0).max(PLACEMENT_K_MAX),
  dailyXp: z.number().int().min(10).max(500),
  theme: z.string(),
  mode: z.enum(["light", "dark", "system"]),
  board: z.string(),
  pieces: z.string(),
  sound: z.boolean(),
  engineDepth: z.number().int().min(8).max(24),
  /** Engine lines shown next to a reviewed game. 0 = off. */
  engineLines: z.number().int().min(0).max(5),
  /** Eval bar next to the board while playing Shushi. */
  playEvalBar: z.boolean(),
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
  puzzleSetup: false,
  placement: 0,
  dailyXp: 60,
  theme: "sushi-bar",
  mode: "light",
  board: "theme",
  pieces: "shushi",
  sound: true,
  engineDepth: 14,
  engineLines: 3,
  playEvalBar: false,
  activeCourses: ["london", "caro-kann", "kings-indian"],
  onboarded: false,
};

/** Where puzzles start for a chess.com level. Our puzzles carry Lichess ratings, which run higher. */
export const puzzleStart = (elo: number) => Math.max(600, Math.min(2600, Math.round((elo + (elo < 1600 ? 250 : elo < 2000 ? 150 : 75)) / 50) * 50));

/** Lichess ratings run higher than chess.com ones around club level. Rough, but only used to pick a band. */
export function lichessBand(elo: number) {
  const est = elo + (elo < 1600 ? 250 : elo < 2000 ? 150 : 75);
  return est < 1400 ? 1200 : est < 1600 ? 1400 : est < 1800 ? 1600 : est < 2000 ? 1800 : 2000;
}
