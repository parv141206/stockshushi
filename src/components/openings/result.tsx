"use client";
import { Star } from "lucide-react";
import { motion } from "motion/react";
import { useEffect } from "react";
import { Shushi, type Mood } from "@/components/mascot/shushi";
import { cn } from "@/lib/cn";
import { play } from "@/lib/sound";

/** Earned stars are gold in every theme, like the move badges. */
const GOLD = "text-[#e9a820]";

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={`${n} of 3 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3].map((i) => <Star key={i} className={cn("size-3.5", i <= n ? GOLD : "text-line", className)} fill="currentColor" />)}
    </span>
  );
}

/** End of a session. Space or Enter presses the first button. */
export function Result({ mood, stars, title, party, facts, onPrimary, children }: {
  mood: Mood; stars?: number; title: string; party?: boolean; facts: { label: string; value: string }[]; onPrimary: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    play(party ? "victory" : "confirmation");
    if (!party || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const s = getComputedStyle(document.documentElement);
    const colors = ["--accent", "--warn", "--good"].map((v) => s.getPropertyValue(v).trim()).filter((c) => c.startsWith("#"));
    void import("canvas-confetti").then(({ default: fire }) => fire({ particleCount: 110, spread: 85, origin: { y: 0.45 }, ...(colors.length && { colors }) }));
  }, [party]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.repeat || (e.target as HTMLElement).closest("button, a, input, [role=dialog]")) return;
      e.preventDefault();
      onPrimary();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onPrimary]);
  return (
    <div className="h-full grid place-items-center px-8 py-6 text-center">
      <div className="w-full max-w-md flex flex-col items-center">
        <Shushi mood={mood} size={150} />
        {stars !== undefined && (
          <div role="img" aria-label={`${stars} of 3 stars`} className="flex items-end gap-2 mt-4">
            {[1, 2, 3].map((i) => (
              <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.2 + i * 0.18, type: "spring", stiffness: 260, damping: 14 }}>
                <Star className={cn(i === 2 ? "size-16" : "size-12", i <= stars ? GOLD : "text-line")} fill="currentColor" />
              </motion.span>
            ))}
          </div>
        )}
        <h1 className="mt-4 text-[1.75rem] font-black">{title}</h1>
        <dl className="mt-5 w-full flex gap-3">
          {facts.map((f) => (
            <div key={f.label} className="flex-1 flex flex-col-reverse rounded-2xl border border-line bg-raised py-3"><dt className="text-sm text-ink2">{f.label}</dt><dd className="font-display font-black text-xl tabular-nums">{f.value}</dd></div>
          ))}
        </dl>
        <div className="mt-6 w-full flex flex-col gap-3">{children}</div>
      </div>
    </div>
  );
}
