import { bookRouter } from "./routers/book";
import { gamesRouter } from "./routers/games";
import { mistakesRouter } from "./routers/mistakes";
import { openingsRouter } from "./routers/openings";
import { progressRouter } from "./routers/progress";
import { puzzlesRouter } from "./routers/puzzles";
import { settingsRouter } from "./routers/settings";
import { createCaller, router } from "./trpc";

export const appRouter = router({
  settings: settingsRouter,
  progress: progressRouter,
  openings: openingsRouter,
  book: bookRouter,
  puzzles: puzzlesRouter,
  games: gamesRouter,
  mistakes: mistakesRouter,
});
export type AppRouter = typeof appRouter;
export const caller = createCaller(appRouter);
