"use client";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";

export type Mood = "happy" | "cheer" | "think" | "sad" | "sleep" | "wow";

/** Shushi: a piece of salmon nigiri that takes chess seriously. The palette is fixed on purpose. */
export function Shushi({ mood = "happy", size = 120, className }: { mood?: Mood; size?: number; className?: string }) {
  const ink = "#34251b";
  const bounce = mood === "cheer" ? { y: [0, -10, 0], rotate: [0, -4, 4, 0] } : mood === "sad" ? { rotate: [0, -1.5, 0] } : { y: [0, -3, 0] };
  const eye = (cx: number) =>
    mood === "sleep" ? <path key={cx} d={`M${cx - 6} 95q6 5 12 0`} />
    : mood === "cheer" ? <path key={cx} d={`M${cx - 6} 96q6 -8 12 0`} />
    : (
      <g key={cx} stroke="none">
        <circle cx={cx} cy="94" r={mood === "wow" ? 7 : 5.6} fill={ink} />
        <circle cx={cx + (mood === "think" ? 2.4 : 1.8)} cy={mood === "think" ? 90.8 : 92} r="1.9" fill="#fff" />
      </g>
    );
  return (
    <motion.svg viewBox="0 0 160 150" width={size} height={(size * 150) / 160} role="img" aria-label={`Shushi, ${mood}`} className={cn("shrink-0 overflow-visible", className)}
      animate={bounce} transition={{ duration: mood === "cheer" ? 0.7 : 3, repeat: Infinity, ease: "easeInOut" }}>
      <ellipse cx="80" cy="138" rx="52" ry="6" fill="#000" opacity=".1" />
      <g stroke={ink} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        {/* tail */}
        <path d="M134 58q18 -20 22 -16q3 9 -5 20q9 9 5 18q-9 1 -21 -10z" fill="#e9633a" />
        {/* rice */}
        <rect x="24" y="70" width="112" height="60" rx="29" fill="#fffdf7" />
        <path d="M44 120q4 3 8 0M106 121q4 3 8 0M74 124q4 2 8 0" stroke="#e6dccb" strokeWidth="3" fill="none" />
        {/* salmon */}
        <path d="M14 76C12 40 40 22 80 22s68 18 66 54c0 9 -8 10 -16 7C98 73 62 73 30 83c-8 3 -16 2 -16 -7z" fill="#f47b50" />
        <path d="M46 34q-9 16 -6 38M72 27q-4 18 -2 42M99 28q5 18 3 41M122 39q7 14 5 34" stroke="#ffcdb6" strokeWidth="6" fill="none" />
        {/* crown-ish pawn hat */}
        <g transform="rotate(8 80 14)">
          <circle cx="82" cy="9" r="8" fill="#ffd45e" />
          <path d="M70 26q3 -10 12 -10t12 10z" fill="#ffd45e" />
        </g>
        <g fill="none">{eye(62)}{eye(98)}</g>
        {mood === "sad" ? <path d="M73 111q7 -7 14 0" fill="none" />
          : mood === "wow" ? <ellipse cx="80" cy="109" rx="5" ry="6" fill="#b5402a" />
          : mood === "cheer" ? <path d="M70 104q10 15 20 0z" fill="#b5402a" />
          : mood === "think" ? <path d="M75 108q6 -3 11 1" fill="none" />
          : <path d="M72 105q8 8 16 0" fill="none" />}
      </g>
      <circle cx="49" cy="105" r="6" fill="#ffb3a0" opacity=".85" />
      <circle cx="111" cy="105" r="6" fill="#ffb3a0" opacity=".85" />
      {mood === "sleep" && <text x="128" y="28" fontFamily="Nunito Variable" fontWeight="900" fontSize="22" fill="var(--ink3)">z</text>}
    </motion.svg>
  );
}

/** Mascot with a speech bubble: the app's coaching voice. */
export function ShushiSays({ mood, children, size = 84, className }: { mood?: Mood; children: React.ReactNode; size?: number; className?: string }) {
  return (
    <div className={cn("flex items-end gap-3", className)}>
      <Shushi mood={mood} size={size} />
      <div aria-live="polite" className="relative flex-1 min-w-0 rounded-2xl rounded-bl-md border border-line bg-raised shadow-soft px-4 py-3 text-ink leading-relaxed">{children}</div>
    </div>
  );
}
