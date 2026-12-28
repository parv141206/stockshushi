"use client";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { useState } from "react";
import superjson from "superjson";
import type { AppRouter } from "@/server/api/root";

/** Usage: `const q = api.puzzles.next.useQuery(...)`, `const utils = api.useUtils()`. */
export const api = createTRPCReact<AppRouter>();

/** The session ran out: a reload brings up the sign-in page, and afterwards the same page again. */
const onError = (e: unknown) => { if ((e as { data?: { code?: string } } | null)?.data?.code === "UNAUTHORIZED") location.reload(); };

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ queryCache: new QueryCache({ onError }), mutationCache: new MutationCache({ onError }), defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } } }));
  const [client] = useState(() => api.createClient({ links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })] }));
  return (
    <api.Provider client={client} queryClient={qc}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </api.Provider>
  );
}
