"use client";
import type { ReactNode } from "react";

/** The biggest square board that fits its parent, with a strip above and below and an optional eval bar. No page scroll. */
export function BoardStage({ top, bottom, bar, children }: { top: ReactNode; bottom: ReactNode; bar?: ReactNode; children: ReactNode }) {
  const side = bar ? 36 : 0;
  return (
    <div className="flex-1 min-w-0 min-h-0 grid place-items-center [container-type:size]">
      <div style={{ width: `min(100cqw, calc(100cqh - ${72 - side}px))` }}>
        <div className="h-9 flex items-center" style={{ paddingLeft: side }}>{top}</div>
        <div className="flex gap-2">{bar}<div className="flex-1 min-w-0">{children}</div></div>
        <div className="h-9 flex items-center" style={{ paddingLeft: side }}>{bottom}</div>
      </div>
    </div>
  );
}
