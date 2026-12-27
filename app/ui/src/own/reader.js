/* The second reader, in the browser: the same two PP-OCRv6 models that RapidOCR uses in our tests. `ort` is onnxruntime-web, `bytes(name)` fetches a file. */
import { bounded, clip, lift, lines, padded, resize, tensor } from "./geometry.js";

export async function openReader(ort, bytes) {
  const [find, read, keys] = await Promise.all([bytes("find.onnx"), bytes("read.onnx"), bytes("keys.txt")]);
  const options = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const finder = await ort.InferenceSession.create(find, options), reader = await ort.InferenceSession.create(read, options);
  const chars = ["", ...new TextDecoder().decode(keys).split("\n"), " "];

  async function text(img) {
    img = bounded(img);
    const W = Math.floor(48 * Math.max(320 / 48, img.w / img.h)), small = resize(img, Math.min(W, Math.ceil(48 * img.w / img.h)), 48);
    const { fetch_name_0: o } = await reader.run({ x: new ort.Tensor("float32", tensor(small, W), [1, 3, 48, W]) }), [, steps, n] = o.dims, d = o.data;
    let out = "", last = 0, sum = 0, count = 0;
    for (let s = 0; s < steps; s++) { let k = 0, best = -1; for (let i = 0; i < n; i++) { const v = d[s * n + i]; if (v > best) { best = v; k = i; } } if (k && k !== last) { out += chars[k]; sum += best; count++; } last = k; }
    o.dispose?.();
    return { text: out.replaceAll("\uff1a", ":"), score: count ? sum / count : 0 };
  }
  return {
    /* Every line on the page: { box: [x0, y0, x1, y1], text, score, angle }. */
    async page(img, step = () => {}) {
      const small = bounded(img), r = Math.max(1, 736 / Math.min(small.w, small.h)), W = Math.round(Math.floor(small.w * r) / 32) * 32, H = Math.round(Math.floor(small.h * r) / 32) * 32;
      const { fetch_name_0: o } = await finder.run({ x: new ort.Tensor("float32", tensor(resize(small, W, H)), [1, 3, H, W]) }), found = lines(o.data, W, H, small.w, small.h), out = [];
      o.dispose?.();
      for (const [i, c] of found.entries()) {
        step(i, found.length);
        const t = await text(lift(small, c));
        if (!t.text.trim() || t.score < .5) continue;
        const p = c.map(([x, y]) => [x * img.w / small.w, y * img.h / small.h]), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
        out.push({ ...t, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.trunc), angle: Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180 / Math.PI });
      }
      return out;
    },
    /* One value, cut to its ink, as the scored checker reads it. */
    async value(img, [x0, y0, x1, y1]) {
      const crop = clip(img, x0 - 6, y0 - 6, x1 + 6, y1 + 6), t = await text(padded(crop, 12, 8));
      return { text: t.text.replace(/^\s*:\s*/, "").trim(), score: t.score, crop };
    },
  };
}
