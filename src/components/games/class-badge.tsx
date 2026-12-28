import type { MoveClass } from "@/lib/chess/types";

/** Order used in tables. Colours are fixed on purpose, like the mascot, so a class looks the same in every theme. */
export const CLASSES: { key: MoveClass; label: string; says: string; color: string; glyph: React.ReactNode }[] = [
  { key: "brilliant", label: "Brilliant", says: "is brilliant", color: "#7c4fe0", glyph: <path d="M12 4.5l1.9 5.6 5.6 1.9-5.6 1.9-1.9 5.6-1.9-5.6L4.5 12l5.6-1.9z" fill="#fff" /> },
  { key: "great", label: "Great", says: "is a great move", color: "#2f7fd6", glyph: <path d="M5 16.5V8l4 3.2L12 6l3 5.2L19 8v8.5z" fill="#fff" /> },
  { key: "best", label: "Best", says: "is the best move", color: "#23895a", glyph: <><circle cx="12" cy="12" r="6.3" /><circle cx="12" cy="12" r="2.3" fill="#fff" stroke="none" /></> },
  { key: "excellent", label: "Excellent", says: "is excellent", color: "#4a9d4f", glyph: <path d="M6.5 11.5L12 6.5l5.5 5M6.5 17.5l5.5-5 5.5 5" /> },
  { key: "good", label: "Good", says: "is a good move", color: "#7d9a5b", glyph: <path d="M6.5 14.5L12 9l5.5 5.5" /> },
  { key: "book", label: "Book", says: "is a book move", color: "#9a7250", glyph: <path d="M8 5.5h8v13l-4-3.4-4 3.4z" fill="#fff" /> },
  { key: "forced", label: "Forced", says: "was the only move", color: "#7f8793", glyph: <path d="M5.5 12h11M12.5 7.5L17 12l-4.5 4.5M19 7v10" /> },
  { key: "inaccuracy", label: "Inaccuracy", says: "is an inaccuracy", color: "#cf9a1c", glyph: <path d="M5.5 13.5c2-4 4.5-4 6.5-1.5s4.5 2.5 6.5-1.5" /> },
  { key: "mistake", label: "Mistake", says: "is a mistake", color: "#e07f2c", glyph: <path d="M6.5 9.500L12 15l5.5-5.5" /> },
  { key: "miss", label: "Miss", says: "misses a chance", color: "#cf5b91", glyph: <><circle cx="10.5" cy="13.5" r="5" /><circle cx="18" cy="6" r="1.9" fill="#fff" stroke="none" /></> },
  { key: "blunder", label: "Blunder", says: "is a blunder", color: "#cf3f34", glyph: <path d="M13.5 4.500L7 13.200h4.200L9.8 19.5 17 10.600h-4.400z" fill="#fff" /> },
];
export const classOf = (k: MoveClass) => CLASSES.find((c) => c.key === k)!;
export const isBad = (k: MoveClass) => k === "inaccuracy" || k === "mistake" || k === "miss" || k === "blunder";
/** Worth drilling: these become rows in `mistakes`. */
export const isDrill = (k: MoveClass) => isBad(k) && k !== "inaccuracy";

export function ClassBadge({ cls, size = 18, ring }: { cls: MoveClass; size?: number; ring?: boolean }) {
  const c = classOf(cls);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" aria-label={c.label} className="shrink-0" style={ring ? { filter: "drop-shadow(0 1px 3px rgb(0 0 0 / .4))" } : undefined}>
      <rect x="1" y="1" width="22" height="22" rx="8" fill={c.color} stroke={ring ? "#fff" : "none"} strokeWidth="1.6" />
      <g fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{c.glyph}</g>
    </svg>
  );
}
