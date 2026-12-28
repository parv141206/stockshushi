"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ShushiSays, type Mood } from "@/components/mascot/shushi";
import { CoursePicker } from "@/components/settings/course-picker";
import { Range } from "@/components/settings/range";
import { ThemeGallery } from "@/components/settings/theme-gallery";
import { Button, inputClass, Segmented } from "@/components/ui";
import { cn } from "@/lib/cn";
import { play } from "@/lib/sound";
import { puzzleStart } from "@/lib/settings";
import { useSaveSettings } from "@/lib/use-save-settings";
import { useSettings } from "@/lib/use-settings";

const GOALS = [{ xp: 30, name: "Light", hint: "About 10 minutes" }, { xp: 60, name: "Steady", hint: "About 20 minutes" }, { xp: 100, name: "Serious", hint: "About 35 minutes" }];

export function Welcome() {
  const s = useSettings();
  const save = useSaveSettings();
  const router = useRouter();
  const [i, setI] = useState(0);
  // From the store, not from the hook: the hook returns the defaults while hydrating.
  const [name, setName] = useState(() => useSettings.getState().name);
  const [user, setUser] = useState(() => useSettings.getState().chesscomUser);

  const finish = () => {
    save({ name: name.trim(), chesscomUser: user.trim(), onboarded: true });
    play("confirmation");
    router.push("/");
  };
  const hi = name.trim() ? `, ${name.trim()}` : "";
  const steps: { mood: Mood; say: ReactNode; body: ReactNode }[] = [
    { mood: "cheer", say: <>Back at the board! I&apos;m Shushi. The openings you forgot are still in there somewhere. We will dig them out one rep at a time. What should I call you?</>,
      body: <input autoFocus aria-label="Your name" className={cn(inputClass, "h-14 text-xl px-5 rounded-2xl")} placeholder="Your name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /> },
    { mood: "think", say: <>Nice to meet you{hi}. Where did you leave off? A guess is fine, you can change it any time.</>,
      body: (
        <div className="flex flex-col gap-7">
          <div><h2 className="font-extrabold mb-2">My chess.com level, roughly</h2><Range label="My level" min={400} max={2400} step={50} value={s.elo} onCommit={(elo) => save({ elo, puzzleRating: puzzleStart(elo) })} /></div>
          <div><h2 className="font-extrabold mb-3">How much per day?</h2>
            <div role="radiogroup" aria-label="Daily goal" className="grid grid-cols-3 gap-3">
              {GOALS.map((g) => (
                <button key={g.xp} type="button" role="radio" aria-checked={s.dailyXp === g.xp} onClick={() => save({ dailyXp: g.xp })} className={cn("rounded-2xl border-2 p-4 text-left", s.dailyXp === g.xp ? "border-accent bg-accent-soft" : "border-line bg-raised hover:border-ink3")}>
                  <span className="block font-display font-black text-lg">{g.name}</span><span className="block text-sm text-ink2">{g.hint}, {g.xp} XP</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) },
    { mood: "happy", say: <>Which openings do we bring back first? Two or three are plenty. I would take one for White and one or two for Black.</>,
      body: <CoursePicker value={s.activeCourses} onChange={(activeCourses) => save({ activeCourses })} /> },
    { mood: "cheer", say: <>Last one. Make it cozy.</>,
      body: (
        <div className="flex flex-col gap-5">
          <Segmented className="self-start" label="Light or dark" value={s.mode} onChange={(mode) => save({ mode })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "Same as my computer" }]} />
          <ThemeGallery />
          <label className="flex items-center gap-4"><span className="font-semibold shrink-0">chess.com username</span><input className={cn(inputClass, "max-w-72")} maxLength={60} autoComplete="off" spellCheck={false} placeholder="Optional" value={user} onChange={(e) => setUser(e.target.value)} /><span className="text-sm text-ink2">You can add it later in Settings.</span></label>
        </div>
      ) },
  ];
  const step = steps[i]!;
  const last = i === steps.length - 1;
  return (
    <div className="fixed inset-0 z-40 bg-bg overflow-y-auto">
      <form className="min-h-full mx-auto max-w-[900px] px-8 pt-6 pb-3 flex flex-col" onSubmit={(e) => { e.preventDefault(); if (last) finish(); else setI(i + 1); }}>
        <div className="flex items-center gap-4">
          <div className="flex gap-2 flex-1" role="img" aria-label={`Step ${i + 1} of ${steps.length}`}>{steps.map((_, k) => <span key={k} className={cn("h-2.5 flex-1 rounded-full transition-colors duration-300", k <= i ? "bg-accent" : "bg-line")} />)}</div>
          <Button variant="ghost" size="sm" onClick={finish}>Skip</Button>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }} className="flex-1 flex flex-col justify-center gap-6 py-5">
            <ShushiSays mood={step.mood} size={i === 0 ? 150 : 96} className="text-lg">{step.say}</ShushiSays>
            {step.body}
          </motion.div>
        </AnimatePresence>
        <div className="sticky bottom-0 flex justify-between bg-bg py-3">
          <Button variant="ghost" size="lg" className={cn(i === 0 && "invisible")} onClick={() => setI(i - 1)}><ArrowLeft className="size-5" />Back</Button>
          <Button type="submit" size="lg">{last ? "Let's play" : "Continue"}<ArrowRight className="size-5" /></Button>
        </div>
      </form>
    </div>
  );
}
