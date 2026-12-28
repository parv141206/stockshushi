import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import { db, dbReady, ref } from "@/server/db";

export async function createContext() {
  await dbReady;
  return { db, ref };
}

const t = initTRPC.context<typeof createContext>().create({ transformer: superjson });
export const router = t.router;
export const publicProcedure = t.procedure;
export const createCaller = t.createCallerFactory;
