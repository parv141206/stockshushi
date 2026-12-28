// Usage: node scripts/shot.mjs <path> <out.png> [width] [height]. Prints console errors. Needs the dev server and Chrome.
import { chromium } from "playwright-core";
const [, , route = "/", out = "shots/out.png", w = "1440", h = "900"] = process.argv;
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on("console", (m) => m.type() === "error" && console.log("console error:", m.text()));
p.on("pageerror", (e) => console.log("page error:", e.message));
await p.goto(`${process.env.BASE ?? "http://localhost:3456"}${route}`, { waitUntil: "load" });
await p.waitForTimeout(2500);
await p.screenshot({ path: out });
await b.close();
