// Runs the Maia-3 chess model (CSSLab, University of Toronto, https://maiachess.com) off the main thread.
// Adapted from public/maia-worker.js in github.com/CSSLab/maia-platform-frontend, AGPL-3.0.
// In:  { id, tokens: Float32Array(64*12), eloSelf, eloOppo }
// Out: { id, logits: Float32Array(4352) } or { id, error }
importScripts("/maia/ort/ort.wasm.min.js");
ort.env.wasm.wasmPaths = new URL("/maia/ort/", self.location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

// "basic" is what upstream uses: heavier graph optimisation shifts the move probabilities slightly.
const session = fetch("/maia/maia3_simplified.onnx")
  .then((r) => {
    if (!r.ok) throw new Error(`Maia model missing (HTTP ${r.status})`);
    return r.arrayBuffer();
  })
  .then((model) => ort.InferenceSession.create(model, { graphOptimizationLevel: "basic" }));
session.catch(() => {}); // reported with each request below

let last = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id, tokens, eloSelf, eloOppo } = data;
  last = last.then(async () => {
    try {
      const s = await session;
      const out = await s.run({
        tokens: new ort.Tensor("float32", tokens, [1, 64, 12]),
        elo_self: new ort.Tensor("float32", Float32Array.of(eloSelf), [1]),
        elo_oppo: new ort.Tensor("float32", Float32Array.of(eloOppo), [1]),
      });
      self.postMessage({ id, logits: new Float32Array(out.logits_move.data) });
    } catch (e) {
      self.postMessage({ id, error: e?.message || String(e) });
    }
  });
};
