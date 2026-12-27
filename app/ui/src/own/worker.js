/* Runs the reader away from the page, so the page stays smooth. Nothing here sends a picture anywhere: it only fetches its own files. */
import * as ort from "onnxruntime-web/wasm";
import { measure, poor, tilted, turn } from "./geometry.js";
import { openReader } from "./reader.js";
import { spots } from "./spots.js";

const SIZE = { "find.onnx": 9929594, "read.onnx": 21234383, "keys.txt": 75000, "ort-wasm-simd-threaded.wasm": 14848852 }, ALL = Object.values(SIZE).reduce((a, b) => a + b), got = {};
let reader = null, page = null;
const tell = (type, more) => postMessage({ type, ...more });
async function bytes(name) {
  const url = new URL(name, self.location.href).href;
  let store = null; try { store = await caches.open("yathavat-reader-1"); } catch { /* private windows may refuse */ }
  const kept = await store?.match(url).catch(() => null);
  if (kept) { const b = new Uint8Array(await kept.arrayBuffer()); got[name] = SIZE[name]; return b; }
  const r = await fetch(url).catch(() => { throw new Error("The reader didn’t finish downloading."); }); if (!r.ok) throw new Error(`The reader’s file ${name} didn’t download (${r.status}).`);
  const parts = [], from = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await from.read().catch(() => { throw new Error("The reader didn’t finish downloading."); }); if (done) break; parts.push(value); n += value.length; got[name] = Math.min(n, SIZE[name]); tell("loading", { share: Object.values(got).reduce((a, b) => a + b, 0) / ALL }); }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  try { await store?.put(url, new Response(all)); } catch { /* no room to keep it */ }
  return all;
}
const open = () => (reader ||= (async () => { ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = (await bytes("ort-wasm-simd-threaded.wasm")).buffer; return openReader(ort, bytes); })().catch(e => { reader = null; throw e; }));

const DO = {
  open: async () => { await open(); return {}; },
  async page({ w, h, rgba }) {
    const d = new Uint8ClampedArray(w * h * 3); for (let i = 0, o = 0; i < rgba.length; i += 4) { const a = rgba[i + 3] / 255; for (let c = 0; c < 3; c++) d[o++] = rgba[i + c] * a + 255 * (1 - a); }
    const r = await open(), step = (at, of) => tell("reading", { at, of });
    let img = { w, h, d }, found = await r.page(img, step);
    const by = tilted(found);
    if (Math.abs(by) > .7 && Math.abs(by) < 30) { img = turn(img, by); found = await r.page(img, step); }
    page = img;
    const sideways = found.length > 2 && found.filter(b => b.box[3] - b.box[1] > 1.3 * (b.box[2] - b.box[0])).length > found.length / 2;
    const out = new Uint8ClampedArray(img.w * img.h * 4); for (let i = 0, o = 0; o < out.length; o += 4) { out[o] = img.d[i++]; out[o + 1] = img.d[i++]; out[o + 2] = img.d[i++]; out[o + 3] = 255; }
    return { w: img.w, h: img.h, rgba: out, sideways, spots: spots(img, found) };
  },
  async value({ box }) { const r = await open(), v = await r.value(page, box); return { text: v.text, score: v.score, photo: poor(measure(v.crop)) }; },
};
let line = Promise.resolve();
self.onmessage = ({ data }) => { line = line.then(async () => { try { const r = await DO[data.do](data); postMessage({ type: "done", id: data.id, ...r }, r.rgba ? [r.rgba.buffer] : []); } catch (e) { postMessage({ type: "failed", id: data.id, message: String(e?.message || e) }); } }); };
