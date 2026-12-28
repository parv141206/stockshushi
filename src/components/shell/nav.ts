import { BarChart3, Compass, Flame, Home, Map, Puzzle, Settings, Swords, Target, TreePine, History, type LucideIcon } from "lucide-react";
export interface NavItem { href: string; label: string; icon: LucideIcon; badge?: "dueOpenings" | "dueMistakes" }
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: "Every day", items: [
    { href: "/", label: "Today", icon: Home },
    { href: "/review", label: "Review", icon: Flame, badge: "dueOpenings" },
  ] },
  { title: "Learn", items: [
    { href: "/openings", label: "Openings", icon: Map },
    { href: "/middlegames", label: "Middlegames", icon: TreePine },
    { href: "/explorer", label: "Explorer", icon: Compass },
  ] },
  { title: "Practise", items: [
    { href: "/puzzles", label: "Puzzles", icon: Puzzle },
    { href: "/play", label: "Play", icon: Swords },
  ] },
  { title: "My chess", items: [
    { href: "/games", label: "Games", icon: History },
    { href: "/mistakes", label: "My mistakes", icon: Target, badge: "dueMistakes" },
    { href: "/stats", label: "Progress", icon: BarChart3 },
  ] },
];
export const SETTINGS_NAV: NavItem = { href: "/settings", label: "Settings", icon: Settings };
