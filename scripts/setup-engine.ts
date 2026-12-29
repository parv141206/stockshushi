// Fills public/engine (Stockfish) and public/maia (Maia-3 model and its runtime). Safe to run again.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const MODEL = {
  // Pinned so the file always matches the hash. Maia-3 by CSSLab, University of Toronto, AGPL-3.0.
  url: "https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/f096dbbae217993153566b64b79b0cdcd6c36540/public/maia3/maia3_simplified.onnx",
  file: path.join(root, "public/maia/maia3_simplified.onnx"),
  bytes: 45_683_801,
  sha256: "47172964fecdc8ee8018e15059dc679baef550766bc7adacec227ada1288624b",
};
const COPIES: { from: string; to: string; files: string[] }[] = [
  {
    from: "node_modules/stockfish/bin",
    to: "public/engine",
    files: ["stockfish-19-lite.js", "stockfish-19-lite.wasm", "stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm", "stockfish-19.js", "stockfish-19.wasm"],
  },
  {
    from: "node_modules/onnxruntime-web/dist",
    to: "public/maia/ort",
    files: ["ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"],
  },
];

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export async function setupEngine() {
  for (const { from, to, files } of COPIES) {
    await mkdir(path.join(root, to), { recursive: true });
    for (const f of files) {
      const src = path.join(root, from, f);
      const dest = path.join(root, to, f);
      await copyFile(src, dest);
      if ((await stat(dest)).size !== (await stat(src)).size) throw new Error(`Copy of ${f} is incomplete`);
    }
    console.log(`${to}: ${files.length} files ready`);
  }

  const have = await readFile(MODEL.file).catch(() => null);
  if (have && sha256(have) === MODEL.sha256) {
    console.log("Maia-3 model: already here");
    return;
  }
  console.log("Maia-3 model: downloading 46 MB...");
  const res = await fetch(MODEL.url);
  if (!res.ok) throw new Error(`Maia-3 download failed: HTTP ${res.status}`);
  const data = new Uint8Array(await res.arrayBuffer());
  if (data.length !== MODEL.bytes || sha256(data) !== MODEL.sha256) throw new Error("Maia-3 download is damaged, please run setup again");
  await writeFile(`${MODEL.file}.part`, data);
  await rename(`${MODEL.file}.part`, MODEL.file);
  console.log("Maia-3 model: ready");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await setupEngine();
