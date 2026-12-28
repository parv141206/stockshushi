import type { Metadata } from "next";
import { PlanQuiz } from "@/components/middlegames/plan-quiz";
export const metadata: Metadata = { title: "Plan quiz" };
export default async function P({ params }: { params: Promise<{ slug: string }> }) { return <PlanQuiz slug={(await params).slug} />; }
