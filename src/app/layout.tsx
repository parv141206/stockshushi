import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { CSSProperties } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { TRPCProvider } from "@/lib/trpc";
import { colorScheme, themeVars } from "@/lib/themes";
import { Login } from "@/components/shell/login";
import { COOKIE, loginRequired, sessionUser } from "@/server/auth";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { asUser } from "@/server/db";
import { getSettings } from "@/server/settings";
import "./globals.css";

export const metadata: Metadata = { title: { default: "StockShushi", template: "%s · StockShushi" }, description: "A cozy place to get good at chess.", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await sessionUser((await cookies()).get(COOKIE)?.value);
  // Read here so the first paint already has the right theme.
  const s = user !== null ? await asUser(user, () => getSettings()) : DEFAULT_SETTINGS;
  return (
    <html lang="en" style={{ ...themeVars(s.theme, s.board), colorScheme: colorScheme(s.mode) } as CSSProperties}>
      <body>
        {user !== null ? (
          <TRPCProvider>
            <AppShell initialSettings={s} canLogOut={loginRequired}>{children}</AppShell>
          </TRPCProvider>
        ) : <Login />}
      </body>
    </html>
  );
}
