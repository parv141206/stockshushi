/** The openings we have courses for, told apart by the published opening name. Order does not matter: a name fits one at most. */
const FAMILIES: [slug: string, name: RegExp][] = [
  ["london", /London System/],
  ["caro-kann", /^Caro-Kann Defense/],
  ["french", /^French Defense/],
  ["italian", /^Italian Game/],
  ["ruy-lopez", /^Ruy Lopez/],
  ["sicilian", /^Sicilian Defense/],
  ["english", /^English Opening/],
  ["kings-indian", /^King's Indian Defense/],
];

/** "london" for "Queen's Pawn Game: Accelerated London System". The course for the other side is `vs-` plus this. */
export const openingFamily = (name: string): string | null => FAMILIES.find(([, re]) => re.test(name))?.[0] ?? null;
