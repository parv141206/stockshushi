import type { PlayLine } from "@/lib/chess/course-tree";

export interface Reply { uci: string; san: string; share: number }
/** Position key -> what people at the user's level play there, most popular first. */
export type Replies = Record<string, Reply[]>;
/** Position key -> how well the user knows it, 0..1. Missing = never seen. */
export type Strength = Record<string, number>;

/** How often a branch should come up: how common it is, times up to 3 when the user is weak there. */
export const replyWeight = (share: number, weakness: number) => (share + 0.04) * (1 + 2 * weakness);

export function pickWeighted<T>(items: { item: T; weight: number }[], rng: () => number): T | undefined {
  let r = rng() * items.reduce((a, x) => a + x.weight, 0);
  for (const x of items) if ((r -= x.weight) < 0) return x.item;
  return items.at(-1)?.item;
}

function weakness(lines: PlayLine[], from: number, strength: Strength) {
  const keys = new Set(lines.flatMap((l) => l.steps.slice(from).filter((s) => s.mine).map((s) => s.epd)));
  if (!keys.size) return 0;
  return 1 - [...keys].reduce((a, k) => a + (strength[k] ?? 0), 0) / keys.size;
}

/** Walk down from the start, choosing the opponent's reply at each fork, until one line is left. */
export function pickLine(lines: PlayLine[], replies: Replies, strength: Strength, rng: () => number = Math.random): PlayLine | undefined {
  let live = lines;
  for (let i = 0; live.length > 1; i++) {
    const groups = new Map<string, PlayLine[]>();
    for (const l of live) {
      const k = l.steps[i]?.uci ?? "end";
      groups.set(k, [...(groups.get(k) ?? []), l]);
    }
    if (groups.size === 1) {
      if (groups.has("end")) return pickWeighted(live.map((item) => ({ item, weight: 1 })), rng);
      continue;
    }
    const here = live.find((l) => l.steps[i])!.steps[i]!;
    live = pickWeighted([...groups].map(([uci, item]) => {
      const weak = weakness(item, i, strength);
      // My own forks have no popularity: every course move there counts the same.
      const share = here.mine || uci === "end" ? 0.2 : replies[here.epd]?.find((r) => r.uci === uci)?.share ?? 0;
      return { item, weight: replyWeight(share, weak) };
    }), rng)!;
  }
  return live[0];
}

export interface Surprise extends Reply { /** Index of the opponent step it replaces. */ at: number }

/** Replies people really play along this line that the course does not cover. `skip` holds "epd uci" keys already used or known. */
export function surprises(line: PlayLine, upTo: number, replies: Replies, skip: (epd: string, uci: string) => boolean, minShare = 0.02): Surprise[] {
  return line.steps.slice(0, upTo + 1).flatMap((s, at) =>
    // Move one is a different opening, not a surprise inside this one.
    s.mine || at === 0 ? [] : (replies[s.epd] ?? []).filter((r) => r.share >= minShare && r.uci !== s.uci && !skip(s.epd, r.uci)).map((r) => ({ ...r, at })));
}
