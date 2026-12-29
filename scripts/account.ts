/** Sets the username and password: `pnpm account`. With `--add` it is for another person, who gets their own progress. Online: `pnpm account --cloud` (reads .env.cloud.local). */
import { createInterface } from "node:readline";

const cloud = process.argv.includes("--cloud");
if (cloud) {
  try { process.loadEnvFile(".env.cloud.local"); } catch { console.error("There is no .env.cloud.local. Run: vercel env pull .env.cloud.local --environment production"); process.exit(1); }
  if (!process.env.TURSO_DATABASE_URL) { console.error("TURSO_DATABASE_URL is not in .env.cloud.local."); process.exit(1); }
}
if (!process.stdin.isTTY) { console.error("Run this in a terminal of your own, so the password stays private."); process.exit(1); }

let hide = false;
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const out = rl as unknown as { _writeToOutput: (s: string) => void };
const write = out._writeToOutput.bind(rl);
out._writeToOutput = (s) => { if (!hide || /[\r\n]/.test(s)) write(hide ? "\n" : s); };
const ask = (q: string, secret = false) => new Promise<string>((ok) => { process.stdout.write(q); hide = secret; rl.question("", (a) => { hide = false; ok(a); }); });

const { accountIdFor, setAccount } = await import("../src/server/auth");
try {
  const username = await ask("Username: ");
  const password = await ask("Password (hidden): ", true);
  if (password !== (await ask("Same password again: ", true))) throw new Error("The two passwords differ. Nothing was changed.");
  await setAccount(username, password, process.argv.includes("--add") ? await accountIdFor(username) : 1);
  console.log(`Done. Sign in ${cloud ? "online" : "on this computer"} as ${username.trim().toLowerCase()}.`);
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
rl.close();
process.exit();
