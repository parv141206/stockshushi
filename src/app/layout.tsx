import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { TRPCProvider } from "@/lib/trpc";
import { colorScheme, themeVars } from "@/lib/themes";
import { getSettings } from "@/server/settings";
import "./globals.css";

export const metadata: Metadata = { title: { default: "StockShushi", template: "%s · StockShushi" }, description: "A cozy place to get good at chess." };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Settings live in a local file, so the first paint already has the right theme.
  const s = await getSettings();
  return (
    <html lang="en" style={{ ...themeVars(s.theme, s.board), colorScheme: colorScheme(s.mode) } as CSSProperties}>
      <body>
        <TRPCProvider>
          <AppShell initialSettings={s}>{children}</AppShell>
        </TRPCProvider>
      </body>
    </html>
  );
}
