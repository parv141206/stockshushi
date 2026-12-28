type Pair = [light: string, dark: string];
export interface Theme {
  id: string;
  name: string;
  blurb: string;
  bg: Pair; panel: Pair; raised: Pair; line: Pair;
  ink: Pair; ink2: Pair; ink3: Pair;
  accent: Pair; accentInk: Pair; accentDeep: Pair; accentSoft: Pair;
  boardLight: string; boardDark: string;
}

const inks = (a: string, b: string, c: string, d: string, e: string, f: string) => ({
  ink: [a, d] as Pair, ink2: [b, e] as Pair, ink3: [c, f] as Pair,
});

export const THEMES: Theme[] = [
  { id: "sushi-bar", name: "Sushi Bar", blurb: "Salmon, rice and warm wood",
    bg: ["#f5ece0", "#1b1512"], panel: ["#fdf8f0", "#241c18"], raised: ["#ffffff", "#2f2520"], line: ["#e8dac6", "#40332b"],
    ...inks("#34251b", "#69543f", "#7b6653", "#f7ede2", "#cdbbaa", "#a8968a"),
    accent: ["#b63f1e", "#f58a5f"], accentInk: ["#ffffff", "#2b1008"], accentDeep: ["#97300f", "#b9552e"], accentSoft: ["#fde3d6", "#4a2a1c"],
    boardLight: "#f6e3c8", boardDark: "#cf8f63" },
  { id: "koi-pond", name: "Koi Pond", blurb: "Still water, lily pads",
    bg: ["#e4efee", "#0f191b"], panel: ["#f4faf9", "#162326"], raised: ["#ffffff", "#1f2f33"], line: ["#cbdedc", "#2d4247"],
    ...inks("#15302f", "#3f5f5e", "#536e6d", "#e6f4f3", "#adc8c7", "#87a5a5"),
    accent: ["#0b706e", "#55cbc2"], accentInk: ["#ffffff", "#04211f"], accentDeep: ["#075352", "#2b8f88"], accentSoft: ["#cdeae6", "#1c4442"],
    boardLight: "#e3eee6", boardDark: "#6fa3a0" },
  { id: "matcha", name: "Matcha", blurb: "Green tea on a slow morning",
    bg: ["#ecf0df", "#141810"], panel: ["#f9fbf1", "#1c2217"], raised: ["#ffffff", "#273020"], line: ["#d7dfc2", "#38432e"],
    ...inks("#28301a", "#515d3b", "#636f4f", "#eff4e4", "#bdc8aa", "#98a585"),
    accent: ["#496f18", "#a5d063"], accentInk: ["#ffffff", "#17230a"], accentDeep: ["#34530d", "#6f9638"], accentSoft: ["#dfebc4", "#33451e"],
    boardLight: "#f0efd2", boardDark: "#86a35e" },
  { id: "sakura", name: "Sakura", blurb: "Petals, paper and pink",
    bg: ["#f8e9ec", "#1b1317"], panel: ["#fff7f8", "#251a20"], raised: ["#ffffff", "#31232b"], line: ["#f0d3da", "#46323c"],
    ...inks("#3c1f2a", "#70495a", "#845f6e", "#f9eaef", "#d2b4c0", "#ad8f9b"),
    accent: ["#b5315e", "#f794b4"], accentInk: ["#ffffff", "#350b1b"], accentDeep: ["#8a1f43", "#c05f80"], accentSoft: ["#fcdbe5", "#4f2636"],
    boardLight: "#fbe8e6", boardDark: "#d78fa3" },
  { id: "cabin", name: "Forest Cabin", blurb: "Pine, wool and firelight",
    bg: ["#ebe5da", "#14150f"], panel: ["#f8f4ec", "#1e1f17"], raised: ["#ffffff", "#2a2b20"], line: ["#dad0be", "#3c3d2e"],
    ...inks("#2b271c", "#5a523f", "#6d6451", "#f3efe2", "#c5bea9", "#9f9984"),
    accent: ["#8a5010", "#e8ac5a"], accentInk: ["#ffffff", "#2a1804"], accentDeep: ["#653906", "#a97530"], accentSoft: ["#f3e0c2", "#473418"],
    boardLight: "#ecd9b6", boardDark: "#9b7146" },
  { id: "lofi", name: "Lo-fi Night", blurb: "Rain on the window, lamp on",
    bg: ["#ebe8f5", "#14121d"], panel: ["#f9f8fe", "#1d1a2a"], raised: ["#ffffff", "#292538"], line: ["#d9d3ec", "#3b3551"],
    ...inks("#2a2340", "#574e74", "#6a6288", "#efecfa", "#bfb7d8", "#9990b5"),
    accent: ["#6442b8", "#b59bf7"], accentInk: ["#ffffff", "#1b0f3d"], accentDeep: ["#48298f", "#7f63c4"], accentSoft: ["#e4dbfa", "#392d5e"],
    boardLight: "#eae5f7", boardDark: "#9484c4" },
  { id: "library", name: "Old Library", blurb: "Parchment, ink and quiet",
    bg: ["#e9ebee", "#10141a"], panel: ["#f8f9fa", "#181d26"], raised: ["#ffffff", "#232a35"], line: ["#d3d8df", "#343d4b"],
    ...inks("#1c2531", "#485565", "#5d6979", "#ebf0f6", "#b3bfcd", "#8d9aaa"),
    accent: ["#29568f", "#82b4ee"], accentInk: ["#ffffff", "#0a1b30"], accentDeep: ["#1a3c69", "#4f7fb6"], accentSoft: ["#d6e4f5", "#223a57"],
    boardLight: "#eae8dc", boardDark: "#7189a8" },
  { id: "cocoa", name: "Hot Cocoa", blurb: "Marshmallows, big blanket",
    bg: ["#f1e8e3", "#17110f"], panel: ["#fbf6f2", "#201816"], raised: ["#ffffff", "#2c211e"], line: ["#e3d3ca", "#43332e"],
    ...inks("#35211b", "#654a41", "#785c52", "#f8ece6", "#d0b9af", "#ab9389"),
    accent: ["#8c3b3b", "#f0a08e"], accentInk: ["#ffffff", "#33110b"], accentDeep: ["#662626", "#b4695a"], accentSoft: ["#f6dcd5", "#4a2b26"],
    boardLight: "#f5e6da", boardDark: "#b0806c" },
];

export const BOARDS: Record<string, { name: string; light: string; dark: string }> = {
  walnut: { name: "Walnut", light: "#f0d9b5", dark: "#b58863" },
  moss: { name: "Moss", light: "#eeeed5", dark: "#7a9a58" },
  slate: { name: "Slate", light: "#dee3e6", dark: "#8ca2ad" },
  plum: { name: "Plum", light: "#ece4ee", dark: "#8f6f9a" },
  sand: { name: "Sand", light: "#f4ead6", dark: "#c4a273" },
  sea: { name: "Sea", light: "#dff0f0", dark: "#4f8d97" },
};

export const PIECES: Record<string, string> = {
  shushi: "Shushi", rhosgfx: "Terracotta", cburnett: "Classic", merida: "Merida", chessnut: "Chessnut", papercut: "Paper cut", firi: "Firi",
  totoy: "Totoy", "kiwen-suwi": "Kiwen", mpchess: "Ink", fantasy: "Fantasy", celtic: "Celtic", spatial: "Spatial",
};

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0]!;

/** CSS variables for <html>. light-dark() follows the element's color-scheme, so light/dark needs no second sheet. */
export function themeVars(themeId: string, boardId: string): Record<string, string> {
  const t = themeById(themeId);
  const ld = (p: Pair) => `light-dark(${p[0]}, ${p[1]})`;
  const b = BOARDS[boardId];
  return {
    "--bg": ld(t.bg), "--panel": ld(t.panel), "--raised": ld(t.raised), "--line": ld(t.line),
    "--ink": ld(t.ink), "--ink2": ld(t.ink2), "--ink3": ld(t.ink3),
    "--accent": ld(t.accent), "--accent-ink": ld(t.accentInk), "--accent-deep": ld(t.accentDeep), "--accent-soft": ld(t.accentSoft),
    // Status colours are the same in every theme. They live here, not in globals.css, because the CSS build
    // rewrites light-dark() in stylesheets in a way that ignores an inline color-scheme.
    "--good": ld(["#2a7532", "#7fd08a"]), "--good-soft": ld(["#d9f0db", "#1f3f25"]),
    "--warn": ld(["#8f5b00", "#f0be5c"]), "--warn-soft": ld(["#fbeccb", "#46351a"]),
    "--bad": ld(["#b52a2a", "#ff9288"]), "--bad-soft": ld(["#fbdcd8", "#4d2322"]),
    "--board-light": b?.light ?? t.boardLight, "--board-dark": b?.dark ?? t.boardDark,
  };
}
export const colorScheme = (mode: string) => (mode === "system" ? "light dark" : mode);
