import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { db, dbReady, ref } from "@/server/db";

export async function createContext(signedIn = false) {
  await dbReady;
  return { db, ref, signedIn };
}

const t = initTRPC.context<typeof createContext>().create({ transformer: superjson });
export const router = t.router;
/** The only kind there is: every call needs a session. */
export const procedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.signedIn) throw new TRPCError({ code: "UNAUTHORIZED", message: "Please sign in." });
  return next();
});
export const createCaller = t.createCallerFactory;
