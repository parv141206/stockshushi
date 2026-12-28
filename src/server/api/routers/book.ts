import { z } from "zod";
import { COURSES } from "@/content/openings";
import { openingFamily } from "@/lib/chess/opening-family";
import { bookMoves, lineName, lineNames, openingName } from "@/server/book";
import { procedure, router } from "../trpc";

export const bookRouter = router({
  moves: procedure.input(z.object({ fen: z.string(), band: z.number().int().optional() })).query(({ input }) => bookMoves(input.fen, input.band)),
  name: procedure.input(z.object({ fen: z.string() })).query(({ input }) => openingName(input.fen)),
  /** Latest opening name along a line of UCI moves from the start position. */
  lineName: procedure.input(z.object({ moves: z.array(z.string()) })).query(({ input }) => lineName(input.moves)),
  /** All names along the line, with the ply where each one starts. */
  lineNames: procedure.input(z.object({ moves: z.array(z.string()) })).query(({ input }) => lineNames(input.moves)),
  /** Plans for both sides of a named opening, from our own courses. Empty when no course covers it. */
  ideas: procedure.input(z.object({ name: z.string() })).query(({ input }) => {
    const family = openingFamily(input.name);
    return COURSES.filter((c) => family && (c.slug === family || c.slug === `vs-${family}`)).map(({ slug, name, side, plans }) => ({ slug, name, side, plans }));
  }),
});
