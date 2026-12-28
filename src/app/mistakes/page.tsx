import type { Metadata } from "next";
import { MistakesPage } from "@/components/mistakes/mistakes-page";

export const metadata: Metadata = { title: "My mistakes" };
export default function P() { return <MistakesPage />; }
