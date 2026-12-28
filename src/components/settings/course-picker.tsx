"use client";
import { Check } from "lucide-react";
import { Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { api } from "@/lib/trpc";

export function CoursePicker({ value, onChange }: { value: string[]; onChange: (slugs: string[]) => void }) {
  const { data, error } = api.openings.list.useQuery();
  if (error) return <p className="text-bad">The openings could not be loaded. {error.message}</p>;
  if (!data) return <Spinner />;
  if (!data.length) return <p className="text-ink2">No opening courses are installed yet.</p>;
  return (
    <div className="grid grid-cols-2 gap-x-6">
      {(["white", "black"] as const).map((side) => (
        <div key={side} className="flex flex-col gap-2">
          <h3 className="font-extrabold flex items-center gap-2"><span className={cn("size-3.5 rounded-full border border-ink3", side === "white" ? "bg-[#fffdf8]" : "bg-[#2b2622]")} />{side === "white" ? "When I play White" : "When I play Black"}</h3>
          {data.filter((c) => c.side === side).map((c) => {
            const on = value.includes(c.slug);
            return (
              <button key={c.slug} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(on ? value.filter((s) => s !== c.slug) : [...value, c.slug])}
                className={cn("flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors", on ? "border-accent bg-accent-soft" : "border-line bg-raised hover:border-ink3")}>
                <span className={cn("grid place-items-center size-5 shrink-0 rounded-md border", on ? "bg-accent border-accent text-accent-ink" : "border-ink3")}>{on && <Check className="size-3.5" strokeWidth={3.5} />}</span>
                <span className="min-w-0"><span className="block font-semibold">{c.name}</span><span className="block text-xs text-ink2 truncate">{c.tagline}</span></span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
