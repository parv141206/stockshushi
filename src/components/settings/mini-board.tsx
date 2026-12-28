"use client";
import { useSettings } from "@/lib/use-settings";

const ROWS = ["bR", "", "bK", "", "", "bP", "", "bP", "wN", "", "wP", "", "", "wQ", "", "wK"];

/** Four by four sample of a board. Without colours it uses the theme around it. */
export function MiniBoard({ light = "var(--board-light)", dark = "var(--board-dark)", pieces, className }: { light?: string; dark?: string; pieces?: string; className?: string }) {
  const mine = useSettings((s) => s.pieces);
  return (
    <div aria-hidden className={`grid grid-cols-4 aspect-square rounded-lg overflow-hidden ${className ?? ""}`}>
      {ROWS.map((p, i) => (
        <div key={i} style={{ background: (i + (i >> 2)) % 2 ? dark : light }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p && <img alt="" src={`/pieces/${pieces ?? mine}/${p}.svg`} className="size-full" />}
        </div>
      ))}
    </div>
  );
}
