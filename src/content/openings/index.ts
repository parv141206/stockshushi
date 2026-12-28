import type { Course } from "@/lib/chess/types";
import { course as london } from "./london";
import { course as italian } from "./italian";
import { course as ruyLopez } from "./ruy-lopez";
import { course as english } from "./english";
import { course as vsCaroKann } from "./vs-caro-kann";
import { course as vsSicilian } from "./vs-sicilian";
import { course as vsKingsIndian } from "./vs-kings-indian";
import { course as caroKann } from "./caro-kann";
import { course as kingsIndian } from "./kings-indian";
import { course as vsLondon } from "./vs-london";
import { course as vsRuyLopez } from "./vs-ruy-lopez";
import { course as vsEnglish } from "./vs-english";
import { course as vsItalian } from "./vs-italian";
import { course as french } from "./french";

/** Every course, in the order shown on the Openings page: White first, then Black. */
export const COURSES: Course[] = [
  london,
  italian,
  ruyLopez,
  english,
  vsCaroKann,
  vsSicilian,
  vsKingsIndian,
  caroKann,
  kingsIndian,
  vsLondon,
  vsRuyLopez,
  vsEnglish,
  vsItalian,
  french,
];
export const courseBySlug = (slug: string) => COURSES.find((c) => c.slug === slug);
