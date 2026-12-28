import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonPage } from "@/components/middlegames/lesson-page";
import { lessonBySlug } from "@/content/middlegames";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: lessonBySlug((await params).slug)?.title }; }
export default async function P({ params }: Props) {
  const { slug } = await params;
  if (!lessonBySlug(slug)) notFound();
  return <LessonPage key={slug} slug={slug} />;
}
