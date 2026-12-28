import { z } from "zod";
import { bookMoves, lineName, openingName } from "@/server/book";
import { procedure, router } from "../trpc";

export const bookRouter = router({
  moves: procedure.input(z.object({ fen: z.string(), band: z.number().int().optional() })).query(({ input }) => bookMoves(input.fen, input.band)),
  name: procedure.input(z.object({ fen: z.string() })).query(({ input }) => openingName(input.fen)),
  /** Latest opening name along a line of UCI moves from the start position. */
  lineName: procedure.input(z.object({ moves: z.array(z.string()) })).query(({ input }) => lineName(input.moves)),
});
