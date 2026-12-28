import { z } from "zod";
import { DEFAULT_SETTINGS, settingsSchema } from "@/lib/settings";
import { getSettings, setSettings } from "@/server/settings";
import { procedure, router } from "../trpc";

export const settingsRouter = router({
  get: procedure.query(() => getSettings()),
  set: procedure.input(settingsSchema.partial()).mutation(({ input }) => setSettings(input)),
  defaults: procedure.output(z.any()).query(() => DEFAULT_SETTINGS),
});
