import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { asUser, db, dbReady, ref } from "@/server/db";

export async function createContext(user: number | null) {
  await dbReady;
  return { db, ref, user };
}

const t = initTRPC.context<typeof createContext>().create({ transformer: superjson });
export const router = t.router;
/** The only kind there is: every call needs a session, and sees only that account's data. */
export const procedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.user === null) throw new TRPCError({ code: "UNAUTHORIZED", message: "Please sign in." });
  return asUser(ctx.user, () => next());
});
export const createCaller = t.createCallerFactory;
