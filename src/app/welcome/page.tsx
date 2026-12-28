import type { Metadata } from "next";
import { Welcome } from "@/components/today/welcome";
export const metadata: Metadata = { title: "Welcome" };
export default function P() { return <Welcome />; }
