"use client";
import { Target } from "lucide-react";
import { useState } from "react";
import { ShushiSays } from "@/components/mascot/shushi";
import { Range } from "@/components/settings/range";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { PLACEMENT_K, puzzleStart } from "@/lib/settings";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";

/** Pick where puzzles start, or let ten quick ones find it. Also used to change the rating later. */
export function RatingSetup({ onDone, first }: { onDone: () => void; first: boolean }) {
  const save = useSaveSettings();
  const elo = useSettings((s) => s.elo);
  const now = useSettings((s) => s.puzzleRating);
  const fit = puzzleStart(elo);
  const [rating, setRating] = useState(first ? fit : now);
  const options = [
    { name: "Warm up", hint: "Mostly easy wins", value: Math.max(400, fit - 300) },
    { name: "My level", hint: `Matches ${elo} on chess.com`, value: fit },
    { name: "Challenge", hint: "Expect to miss some", value: fit + 250 },
  ];
  const done = (placement: number) => { save({ puzzleRating: rating, puzzleSetup: true, placement }); onDone(); };
  return (
    <div className="min-h-full grid place-items-center p-8">
      <div className="w-full max-w-[620px] flex flex-col gap-7">
        <ShushiSays mood="think" size={100}>
          <h1 className="text-xl font-black">{first ? "Where should puzzles start?" : "Change your puzzle rating"}</h1>
          <p className="text-ink2">Puzzles are picked close to this number, and it moves with every one you solve or miss. It runs higher than a chess.com game rating.</p>
        </ShushiSays>
        <div role="radiogroup" aria-label="Starting point" className="grid grid-cols-3 gap-3">
          {options.map((o) => (
            <button key={o.name} type="button" role="radio" aria-checked={rating === o.value} onClick={() => setRating(o.value)}
              className={cn("rounded-2xl border-2 p-4 text-left", rating === o.value ? "border-accent bg-accent-soft" : "border-line bg-raised hover:border-ink3")}>
              <span className="block font-display font-black text-lg">{o.name}</span>
              <span className="block text-sm text-ink2">{o.hint}</span>
              <span className="mt-2 block font-display font-black text-2xl tabular-nums">{o.value}</span>
            </button>
          ))}
        </div>
        <Range label="Puzzle rating" min={400} max={2800} step={25} value={rating} onCommit={setRating} />
        <div className="flex flex-col gap-3">
          <Button size="lg" onClick={() => done(PLACEMENT_K.length)}><Target className="size-5" />Find my level in {PLACEMENT_K.length} puzzles</Button>
          <p className="text-center text-sm text-ink2 -mt-1">Starts at {rating} and moves in big steps until it fits.</p>
          <div className="flex justify-center gap-2">
            <Button variant="secondary" onClick={() => done(0)}>Just use {rating}</Button>
            {!first && <Button variant="ghost" onClick={onDone}>Cancel</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
