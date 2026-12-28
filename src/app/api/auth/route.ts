import { cookies } from "next/headers";
import { z } from "zod";
import { COOKIE, login, logout, SESSION_DAYS } from "@/server/auth";

const body = z.object({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) });

/** Browsers send Origin with every POST and DELETE, so another site cannot sign anyone in or out. */
const sameSite = (req: Request) => {
  try { return new URL(req.headers.get("origin") ?? "").host === req.headers.get("host"); } catch { return false; }
};
const cookie = { httpOnly: true, secure: !!process.env.VERCEL, sameSite: "lax", path: "/" } as const;

export async function POST(req: Request) {
  if (!sameSite(req)) return Response.json({ message: "Wrong origin." }, { status: 403 });
  const input = body.safeParse(await req.json().catch(() => null));
  if (!input.success) return Response.json({ message: "Fill in both fields." }, { status: 400 });
  // Vercel sets this header itself, a visitor cannot fake it.
  const who = req.headers.get("x-real-ip") ?? "local";
  const r = await login(input.data.username, input.data.password, who);
  if (!r.ok) {
    const s = Math.ceil(r.waitMs / 1000);
    return Response.json({ message: `That did not match.${s ? ` Wait ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`} before the next try.` : ""}` }, { status: s ? 429 : 401 });
  }
  (await cookies()).set(COOKIE, r.token, { ...cookie, maxAge: SESSION_DAYS * 86_400 });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!sameSite(req)) return Response.json({ message: "Wrong origin." }, { status: 403 });
  const jar = await cookies();
  await logout(jar.get(COOKIE)?.value);
  jar.set(COOKIE, "", { ...cookie, maxAge: 0 });
  return Response.json({ ok: true });
}
