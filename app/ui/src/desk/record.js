/* The record of decisions, kept in this browser. It is the same format as yathavat/audit.py, so `python -m yathavat verify FILE` reads it too.
   Each entry carries a fingerprint of the entry before it, so a change anywhere breaks the chain. */
export const START = "0".repeat(64);
export const CHOICES = { confirm: "confirmed", reject: "rejected", photo: "asked for a new photo" };

/* ---------- SHA-256 ---------- */
/* Written out because the browser's own is missing on pages served without https. */
const PRIMES = []; for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every(p => n % p)) PRIMES.push(n);
const part = x => ((x - Math.floor(x)) * 2 ** 32) >>> 0, K = PRIMES.map(p => part(Math.cbrt(p))), H = PRIMES.slice(0, 8).map(p => part(Math.sqrt(p)));
const turn = (x, n) => (x >>> n) | (x << (32 - n));
export function sha256(text) {
  const data = new TextEncoder().encode(text), size = (data.length + 72) >> 6 << 6, bytes = new Uint8Array(size), view = new DataView(bytes.buffer), h = [...H], w = new Uint32Array(64);
  bytes.set(data); bytes[data.length] = 128;
  view.setUint32(size - 8, Math.floor(data.length / 2 ** 29)); view.setUint32(size - 4, data.length << 3);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 64; i++) w[i] = i < 16 ? view.getUint32(at + 4 * i)
      : w[i - 16] + (turn(w[i - 15], 7) ^ turn(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (turn(w[i - 2], 17) ^ turn(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (z + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      z = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, z].forEach((x, i) => { h[i] = (h[i] + x) >>> 0; });
  }
  return h.map(x => x.toString(16).padStart(8, "0")).join("");
}

/* ---------- the chain ---------- */
/* Exactly what Python's json.dumps(entry, sort_keys=True, ensure_ascii=False) writes. Entries hold text, whole numbers, lists, true, false and null. */
export const canonical = x => Array.isArray(x) ? "[" + x.map(canonical).join(", ") + "]"
  : x && typeof x === "object" ? "{" + Object.keys(x).sort().map(k => JSON.stringify(k) + ": " + canonical(x[k])).join(", ") + "}" : JSON.stringify(x);
export const fingerprint = ({ hash, ...body }) => sha256(canonical(body));
export const head = log => log.at(-1)?.hash || START;

/* Returns a new log. An entry is never changed or taken out. */
export function add(log, body, now = new Date()) {
  const entry = { ...body, number: log.length + 1, time: now.toISOString().slice(0, 19) + "+00:00", previous: head(log) };
  return [...log, { ...entry, hash: fingerprint(entry) }];
}
/* One entry a line. Python also ends a line at these three characters, so they are written as escapes. */
export const toText = log => log.map(e => JSON.stringify(e).replace(/[\u0085\u2028\u2029]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n").join("");

export function verify(text, noted = "") {
  let last = START, n = 0;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  if (!lines.length) return { ok: false, why: "This file has no entries.", count: 0, at: null };
  for (const line of lines) {
    n++;
    let e = null;
    try { e = JSON.parse(line); } catch { /* not an entry, so it can't match */ }
    if (!e || typeof e !== "object" || e.previous !== last || e.number !== n || e.hash !== fingerprint(e)) return { ok: false, why: `Entry ${n} doesn’t match its fingerprint or its place.`, count: n - 1, at: n };
    last = e.hash;
  }
  if (noted.trim() && noted.trim() !== last) return { ok: false, why: "The last entry isn’t the one you noted down, so entries were cut off or added.", count: n, at: null, head: last };
  return { ok: true, why: "", count: n, at: null, head: last };
}

/* A copy of the record with one letter changed in one accepted value, to show what verify() does with it. */
export function tampered(log) {
  const i = log.findLastIndex(e => e.type === "decision" && e.value);
  if (i < 0) return null;
  const from = log[i].value, at = from.search(/\p{L}|\d/u), c = from[at], to = from.slice(0, at) + (/\d/.test(c) ? (Number(c) + 1) % 10 : c.toLowerCase() === "a" ? "e" : "a") + from.slice(at + 1);
  return { number: i + 1, from, to, text: toText(log.map((e, k) => (k === i ? { ...e, value: to } : e))) };
}
