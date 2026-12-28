import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@libsql/client", "libsql"],
  devIndicators: false,
  poweredByHeader: false,
  // Read from disk at run time, so the bundler cannot see that they are needed.
  outputFileTracingIncludes: { "/*": ["./data/reference.db", "./node_modules/.pnpm/@libsql+linux-x64-gnu*/**/*"] },
  outputFileTracingExcludes: { "/*": ["./data/stockshushi*", "./data/raw/**/*", "./public/**/*", "./shots/**/*"] },
  // Cross-origin isolation gives Stockfish and Maia SharedArrayBuffer, so they can use several threads.
  // Side effect: no third-party iframes or images without CORP headers. Link out instead.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      // 60 MB of engines: download them once a month, not on every visit.
      { source: "/:dir(engine|maia)/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
    ];
  },
};
export default config;
