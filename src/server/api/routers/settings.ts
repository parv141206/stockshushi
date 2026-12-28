import { z } from "zod";
import { DEFAULT_SETTINGS, settingsSchema } from "@/lib/settings";
import { getSettings, setSettings } from "@/server/settings";
import { publicProcedure, router } from "../trpc";

export const settingsRouter = router({
  get: publicProcedure.query(() => getSettings()),
  set: publicProcedure.input(settingsSchema.partial()).mutation(({ input }) => setSettings(input)),
  defaults: publicProcedure.output(z.any()).query(() => DEFAULT_SETTINGS),
});
