import type { Metadata } from "next";
import { Middlegames } from "@/components/middlegames/middlegames";
export const metadata: Metadata = { title: "Middlegames" };
export default function P() { return <Middlegames />; }
