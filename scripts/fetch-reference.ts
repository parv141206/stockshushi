/** Downloads the finished reference.db (puzzles, opening book, names) instead of building it for an hour. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { zstdDecompressSync } from "node:zlib";

const URL_ = "https://github.com/parv141206/stockshushi/releases/download/reference-v1/reference.db.zst";
const SHA256 = "18c42a81ac100401bc9fff5bb5cf15897e7a2e25664b14c44d4e0190f6faba0d";

export async function fetchReference() {
  const dir = process.env.STOCKSHUSHI_DATA ?? path.join(import.meta.dirname, "..", "data");
  const file = path.join(dir, "reference.db");
  if (existsSync(file)) return console.log("reference.db: already here");
  mkdirSync(dir, { recursive: true });
  const res = await fetch(URL_);
  if (!res.ok) throw new Error(`reference.db download failed: HTTP ${res.status}`);
  const packed = new Uint8Array(await res.arrayBuffer());
  if (createHash("sha256").update(packed).digest("hex") !== SHA256) throw new Error("reference.db download is damaged");
  writeFileSync(`${file}.part`, zstdDecompressSync(packed));
  renameSync(`${file}.part`, file);
  console.log("reference.db: ready");
}
