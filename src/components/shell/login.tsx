"use client";
import { useState } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, inputClass } from "@/components/ui";

export function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: f.get("username"), password: f.get("password") }) });
      if (r.ok) return location.reload();
      setError(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? "Something went wrong. Try again.");
    } catch { setError("I cannot reach the server. Check your connection."); }
    setBusy(false);
  };
  return (
    <main className="h-screen overflow-y-auto bg-bg grid place-items-center p-6">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm flex flex-col gap-5">
        <ShushiSays mood={error ? "sad" : "happy"} size={96}><h1 className="text-xl font-black">Welcome back</h1><p className="text-ink2">Sign in and we carry on where you stopped.</p></ShushiSays>
        <label className="font-semibold">Username<input name="username" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={100} className={`${inputClass} mt-1.5`} /></label>
        <label className="font-semibold">Password<input name="password" type="password" required autoComplete="current-password" maxLength={200} className={`${inputClass} mt-1.5`} /></label>
        <p role="alert" className="min-h-5 text-sm text-bad">{error}</p>
        <Button size="lg" type="submit" disabled={busy}>{busy ? "Checking..." : "Sign in"}</Button>
      </form>
    </main>
  );
}
