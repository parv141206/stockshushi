"use client";
import { Board } from "@/components/board/board";
import { ShushiSays } from "@/components/mascot/shushi";
import { Button, Page } from "@/components/ui";
export default function Home() {
  return <Page title="Today"><div className="flex gap-6"><Board className="w-[480px]" fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" movable="white" /><div className="space-y-4"><ShushiSays mood="cheer">Hello!</ShushiSays><Button>Start</Button></div></div></Page>;
}
