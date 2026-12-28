import { cookies } from "next/headers";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "@/server/api/root";
import { COOKIE, validSession } from "@/server/auth";
import { createContext } from "@/server/api/trpc";

const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: async () => createContext(await validSession((await cookies()).get(COOKIE)?.value)),
    onError: ({ path, error }) => console.error(`tRPC ${path}: ${error.message}`),
  });
export { handler as GET, handler as POST };
