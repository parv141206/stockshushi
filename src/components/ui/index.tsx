"use client";
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "good" | "bad";
type Size = "sm" | "md" | "lg";
const base =
  "inline-flex items-center justify-center gap-2 font-display font-extrabold rounded-2xl select-none whitespace-nowrap transition-[transform,box-shadow,background-color,filter] duration-100 disabled:opacity-45 disabled:pointer-events-none";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink shadow-[0_4px_0_var(--accent-deep)] hover:brightness-105 active:translate-y-[3px] active:shadow-[0_1px_0_var(--accent-deep)]",
  secondary: "bg-raised text-ink border border-line shadow-[0_3px_0_var(--line)] hover:bg-panel active:translate-y-[2px] active:shadow-[0_1px_0_var(--line)]",
  ghost: "text-ink2 hover:bg-accent-soft hover:text-ink",
  good: "bg-good-soft text-good hover:brightness-95",
  bad: "bg-bad-soft text-bad hover:brightness-95",
};
const sizes: Record<Size, string> = { sm: "h-8 px-3 text-sm rounded-xl", md: "h-10 px-4 text-[0.9375rem]", lg: "h-12 px-6 text-base" };
export const buttonClass = (variant: Variant = "primary", size: Size = "md", className?: string) => cn(base, variants[variant], sizes[size], className);

export function Button({ variant = "primary", size = "md", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...p} />;
}
export function LinkButton({ variant = "primary", size = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...p} />;
}

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-3xl border border-line bg-raised shadow-soft p-5", className)} {...p} />;
}
export function Chip({ tone = "neutral", className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "good" | "warn" | "bad" }) {
  const tones = { neutral: "bg-bg text-ink2", accent: "bg-accent-soft text-ink", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 h-6 text-xs font-semibold whitespace-nowrap", tones[tone], className)} {...p} />;
}
export function Progress({ value, className, label }: { value: number; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div role="progressbar" aria-label={label ?? "Progress"} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className={cn("h-3 rounded-full bg-line overflow-hidden", className)}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${v * 100}%` }} />
    </div>
  );
}
/** Segmented control. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex p-1 rounded-2xl bg-bg border border-line", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={cn("h-8 px-3 rounded-xl text-sm font-semibold transition-colors", o.value === value ? "bg-raised shadow-soft text-ink" : "text-ink2 hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span role="status" aria-label={label} className="inline-block size-5 rounded-full border-[3px] border-line border-t-accent animate-spin" />;
}
/** Standard page frame: title row, then content. `wide` for board pages. */
export function Page({ title, subtitle, actions, wide, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full px-8 py-7", wide ? "max-w-[1500px]" : "max-w-[1120px]")}>
      <header className="flex items-end gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-black">{title}</h1>
          {subtitle && <p className="text-ink2 mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="ml-auto flex items-center gap-2 shrink-0">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export const inputClass = "h-10 w-full rounded-xl border border-line bg-panel px-3 text-ink placeholder:text-ink3 focus:border-accent focus:outline-none";
