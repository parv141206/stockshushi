import type { Metadata } from "next";
import { Stats } from "@/components/stats/stats";
export const metadata: Metadata = { title: "Progress" };
export default function P() { return <Stats />; }
