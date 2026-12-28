"use client";
import { ArrowLeft, ArrowRight, Puzzle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Shushi } from "@/components/mascot/shushi";
import { Button, Card, LinkButton } from "@/components/ui";
import { lessonBySlug, LESSONS } from "@/content/middlegames";
import { sideToMove } from "@/lib/chess/classify";
import { play } from "@/lib/sound";
import { api } from "@/lib/trpc";
import { MoveTask } from "./move-task";

export function LessonPage({ slug }: { slug: string }) {
  const lesson = lessonBySlug(slug)!;
  const utils = api.useUtils();
  /** 0 = the idea, then one step per example, then practice. */
  const [step, setStep] = useState(0);
  const log = api.progress.middlegameMove.useMutation({ onSuccess: () => void utils.progress.invalidate() });
  const finish = api.progress.finishLesson.useMutation({ onSuccess: () => void utils.progress.invalidate() });
  const done = step > lesson.examples.length;
  const { mutate } = finish;
  useEffect(() => { if (done) { play("victory"); mutate({ slug }); } }, [done, slug, mutate]);
  const back = <Link href="/middlegames" className="inline-flex items-center gap-1 text-sm font-semibold text-ink2 hover:text-ink"><ArrowLeft className="size-4" />Middlegames</Link>;

  if (step === 0) return (
    <div className="mx-auto max-w-[760px] px-8 py-8 flex flex-col gap-5">
      {back}
      <div className="flex items-center gap-5"><Shushi mood="think" size={92} /><div><h1 className="text-[1.75rem] font-black leading-tight">{lesson.title}</h1><p className="text-ink2">{lesson.goal}</p></div></div>
      <Card className="p-6 flex flex-col gap-3 text-base leading-relaxed">{lesson.idea.map((p) => <p key={p}>{p}</p>)}</Card>
      <Card className="p-6"><h2 className="font-black text-lg mb-2">Ask yourself during a game</h2><ul className="flex flex-col gap-2">{lesson.checklist.map((q, i) => <li key={q} className="flex gap-3"><span className="grid place-items-center size-6 shrink-0 rounded-full bg-accent-soft font-display font-black text-sm">{i + 1}</span>{q}</li>)}</ul></Card>
      <Button autoFocus size="lg" className="self-start" onClick={() => setStep(1)}>Try it on the board<ArrowRight className="size-5" /></Button>
    </div>
  );
  if (done) {
    const next = LESSONS[LESSONS.indexOf(lesson) + 1];
    return (
      <div className="h-full grid place-items-center p-8"><Card className="w-[480px] p-7 flex flex-col items-center text-center gap-4">
        <Shushi mood="cheer" size={120} />
        <div><h1 className="text-2xl font-black">{lesson.title}: got it</h1><p className="text-ink2 mt-1">Now make it automatic with puzzles from real games.</p></div>
        {finish.error && <p className="text-bad text-sm">This lesson could not be marked as done. {finish.error.message}</p>}
        <div className="flex flex-col gap-2.5 w-full">{lesson.practice.map((p, i) => <LinkButton key={p.theme} size="lg" variant={i ? "secondary" : "primary"} href={`/puzzles?theme=${p.theme}`}><Puzzle className="size-5" />{p.label}</LinkButton>)}</div>
        {next && <Link href={`/middlegames/lesson/${next.slug}`} className="text-sm font-semibold text-accent hover:underline">Next topic: {next.title}</Link>}
      </Card></div>
    );
  }
  const e = lesson.examples[step - 1]!;
  return (
    <MoveTask key={step} fen={e.fen} side={sideToMove(e.fen)} idea={e} nextLabel="Continue" onFirstTry={(ok) => log.mutate({ ref: `example|${slug}`, correct: ok })} onNext={() => setStep(step + 1)}
      heading={<><div>{back}<h1 className="text-2xl font-black leading-tight mt-1">{lesson.title}</h1><p className="text-sm text-ink2">Example {step} of {lesson.examples.length}</p></div><p className="text-base leading-relaxed">{e.ask}</p></>} />
  );
}
