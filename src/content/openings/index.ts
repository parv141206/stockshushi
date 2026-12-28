import type { Course } from "@/lib/chess/types";

/** Every course, in the order shown on the Openings page. */
export const COURSES: Course[] = [];
export const courseBySlug = (slug: string) => COURSES.find((c) => c.slug === slug);
