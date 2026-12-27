/* The picture work around the two OCR models, written to match RapidOCR 3.10.1. A picture is { w, h, d }, with d holding RGB bytes row by row. */

/* Bilinear, without smoothing, as cv2.resize does it. */
export function resize({ w, h, d }, W, H) {
  const out = new Uint8ClampedArray(W * H * 3), xs = new Int32Array(W * 2), fx = new Float32Array(W);
  for (let x = 0; x < W; x++) { const s = (x + .5) * w / W - .5, a = Math.floor(s); fx[x] = s - a; xs[2 * x] = Math.min(w - 1, Math.max(0, a)) * 3; xs[2 * x + 1] = Math.min(w - 1, Math.max(0, a + 1)) * 3; }
  for (let y = 0, o = 0; y < H; y++) {
    const s = (y + .5) * h / H - .5, a = Math.floor(s), f = s - a, r0 = Math.min(h - 1, Math.max(0, a)) * w * 3, r1 = Math.min(h - 1, Math.max(0, a + 1)) * w * 3;
    for (let x = 0; x < W; x++) { const p = xs[2 * x], q = xs[2 * x + 1], g = fx[x]; for (let c = 0; c < 3; c++) { const t = d[r0 + p + c] * (1 - g) + d[r0 + q + c] * g, b = d[r1 + p + c] * (1 - g) + d[r1 + q + c] * g; out[o++] = Math.round(t * (1 - f) + b * f); } }
  }
  return { w: W, h: H, d: out };
}
/* The sizes RapidOCR allows: nothing over 2000 pixels, nothing under 30. */
export function bounded(img) {
  const fit = r => resize(img, Math.max(32, Math.round(Math.floor(img.w * r) / 32) * 32), Math.max(32, Math.round(Math.floor(img.h * r) / 32) * 32));
  if (Math.max(img.w, img.h) > 2000) img = fit(2000 / Math.max(img.w, img.h));
  if (Math.min(img.w, img.h) < 30) img = fit(30 / Math.min(img.w, img.h));
  return img;
}
/* Pixels to the numbers the models expect: blue, green, red from -1 to 1, one colour after another. */
export function tensor({ w, h, d }, W = w) {
  const out = new Float32Array(3 * W * h);
  for (let c = 0; c < 3; c++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[c * W * h + y * W + x] = d[(y * w + x) * 3 + 2 - c] / 127.5 - 1;
  return out;
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(p) {
  p = p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = q => { const s = []; for (const x of q) { while (s.length > 1 && cross(s.at(-2), s.at(-1), x) <= 0) s.pop(); s.push(x); } s.pop(); return s; };
  return [...half(p), ...half(p.toReversed())];
}
/* The smallest turned rectangle around some points: { cx, cy, w, h, u } with u its direction. */
function smallest(points) {
  const q = hull(points);
  let best = null;
  q.forEach((a, i) => {
    const b = q[(i + 1) % q.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
    let l = Infinity, r = -Infinity, t = Infinity, m = -Infinity;
    for (const [x, y] of q) { const s = x * u[0] + y * u[1], v = -x * u[1] + y * u[0]; l = Math.min(l, s); r = Math.max(r, s); t = Math.min(t, v); m = Math.max(m, v); }
    if (!best || (r - l) * (m - t) < best.w * best.h - 1e-9) { const s = (l + r) / 2, v = (t + m) / 2; best = { w: r - l, h: m - t, u, cx: s * u[0] - v * u[1], cy: s * u[1] + v * u[0] }; }
  });
  return best;
}
/* Its corners from the top left, clockwise. */
function corners({ cx, cy, w, h, u }) {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + a * w / 2 * u[0] - b * h / 2 * u[1], cy + a * w / 2 * u[1] + b * h / 2 * u[0]]).sort((a, b) => a[0] - b[0]);
  const [tl, bl] = p.slice(0, 2).sort((a, b) => a[1] - b[1]), [tr, br] = p.slice(2).sort((a, b) => a[1] - b[1]);
  return [tl, tr, br, bl];
}
/* Lines of text in the detector's map of W by H, given on a page of w by h. */
export function lines(map, W, H, w, h, least = .5, grow = 1.6) {
  const on = new Uint8Array(W * H), seen = new Uint8Array(W * H), out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y * W + x] > .3) { on[y * W + x] = 1; if (x + 1 < W) on[y * W + x + 1] = 1; if (y + 1 < H) { on[(y + 1) * W + x] = 1; if (x + 1 < W) on[(y + 1) * W + x + 1] = 1; } }
  for (let i = 0; i < W * H; i++) {
    if (!on[i] || seen[i]) continue;
    const stack = [i], edge = new Map(); seen[i] = 1;
    while (stack.length) {
      const k = stack.pop(), x = k % W, y = (k - x) / W, e = edge.get(y);
      if (!e) edge.set(y, [x, x]); else { if (x < e[0]) e[0] = x; if (x > e[1]) e[1] = x; }
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const n = (y + b) * W + x + a; if (x + a >= 0 && x + a < W && y + b >= 0 && y + b < H && on[n] && !seen[n]) { seen[n] = 1; stack.push(n); } }
    }
    const r = smallest([...edge].flatMap(([y, [a, b]]) => [[a, y], [b, y]]));
    if (!r || Math.min(r.w, r.h) < 3) continue;
    let sum = 0, n = 0; const reach = Math.hypot(r.w, r.h) / 2 + 1;
    for (let y = Math.max(0, Math.floor(r.cy - reach)); y <= Math.min(H - 1, r.cy + reach); y++) for (let x = Math.max(0, Math.floor(r.cx - reach)); x <= Math.min(W - 1, r.cx + reach); x++) { const a = x - r.cx, b = y - r.cy; if (Math.abs(a * r.u[0] + b * r.u[1]) <= r.w / 2 + .5 && Math.abs(-a * r.u[1] + b * r.u[0]) <= r.h / 2 + .5) { sum += map[y * W + x]; n++; } }
    if (sum / n < least) continue;
    const by = 2 * (r.w * r.h) * grow / (2 * (r.w + r.h));
    const c = corners({ ...r, w: r.w + by, h: r.h + by }).map(([x, y]) => [Math.min(w - 1, Math.max(0, Math.round(x / W * w))), Math.min(h - 1, Math.max(0, Math.round(y / H * h)))]);
    if (Math.floor(Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1])) <= 3 || Math.floor(Math.hypot(c[0][0] - c[3][0], c[0][1] - c[3][1])) <= 3) continue;
    out.push(c);
  }
  out.sort((a, b) => a[0][1] - b[0][1]);
  let row = 0; const keyed = out.map((c, i) => { if (i && c[0][1] - out[i - 1][0][1] >= 10) row++; return [row, c[0][0], c]; });
  return keyed.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(k => k[2]);
}
/* One line, cut out and laid straight. */
export function lift({ w, h, d }, [tl, tr, br, bl]) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), W = Math.max(1, Math.floor(Math.max(far(tl, tr), far(br, bl)))), H = Math.max(1, Math.floor(Math.max(far(tl, bl), far(tr, br)))), out = new Uint8ClampedArray(W * H * 3);
  const cubic = t => { const a = -.75, u = 1 - t; return [((a * (t + 1) - 5 * a) * (t + 1) + 8 * a) * (t + 1) - 4 * a, ((a + 2) * t - (a + 3)) * t * t + 1, ((a + 2) * u - (a + 3)) * u * u + 1, 0]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = x / W, t = y / H, X = (1 - t) * (tl[0] + s * (tr[0] - tl[0])) + t * (bl[0] + s * (br[0] - bl[0])), Y = (1 - t) * (tl[1] + s * (tr[1] - tl[1])) + t * (bl[1] + s * (br[1] - bl[1]));
    const x0 = Math.floor(X), y0 = Math.floor(Y), kx = cubic(X - x0), ky = cubic(Y - y0); kx[3] = 1 - kx[0] - kx[1] - kx[2]; ky[3] = 1 - ky[0] - ky[1] - ky[2];
    for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 4; j++) { if (!ky[j]) continue; const r = Math.min(h - 1, Math.max(0, y0 + j - 1)) * w; for (let i = 0; i < 4; i++) if (kx[i]) v += ky[j] * kx[i] * d[(r + Math.min(w - 1, Math.max(0, x0 + i - 1))) * 3 + c]; } out[(y * W + x) * 3 + c] = Math.round(v); }
  }
  if (H / W < 1.5) return { w: W, h: H, d: out };
  const turned = new Uint8ClampedArray(W * H * 3);
  for (let y = 0; y < W; y++) for (let x = 0; x < H; x++) for (let c = 0; c < 3; c++) turned[(y * H + x) * 3 + c] = out[(x * W + W - 1 - y) * 3 + c];
  return { w: H, h: W, d: turned };
}

/* ---------- the value itself, as yathavat/locate.py, pieces.py and quality.py cut and measure it ---------- */
export function grey({ w, h, d }) { const g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (d[3 * i] * 19595 + d[3 * i + 1] * 38470 + d[3 * i + 2] * 7471 + 32768) >> 16; return { w, h, g }; }
const middle = a => { const s = Float32Array.from(a).sort(), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const part = (a, p) => { const s = Float32Array.from(a).sort(), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (k - i); };
export function clip({ w, h, d }, x0, y0, x1, y1) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1); const W = x1 - x0, H = y1 - y0, out = new Uint8ClampedArray(W * H * 3); for (let y = 0; y < H; y++) out.set(d.subarray(((y0 + y) * w + x0) * 3, ((y0 + y) * w + x1) * 3), y * W * 3); return { w: W, h: H, d: out }; }
export function ink({ w, h, g }) { const paper = middle(g), dark = g.reduce((a, b) => Math.min(a, b), 255), at = paper - Math.max(25, (paper - dark) * .35), m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = g[i] < at ? 1 : 0; return { w, h, m }; }
const stretches = on => { const out = []; let s = -1; for (let i = 0; i <= on.length; i++) { if (on[i] && s < 0) s = i; else if (!on[i] && s >= 0) { out.push([s, i]); s = -1; } } return out; };
const columns = ({ w, h, m }) => { const c = new Uint8Array(w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[x] |= m[y * w + x]; return c; };
const rowsOf = ({ w, h, m }, a, b) => { const r = new Uint8Array(h); for (let y = 0; y < h; y++) for (let x = a; x < b; x++) r[y] |= m[y * w + x]; return r; };
/* Shrinks a box to its ink and leaves out a colon in front. `from` starts it further right, after a label on the same line. */
export function trim(img, [x0, y0, x1, y1]) {
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(img.w, x1); y1 = Math.min(img.h, y1);
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const mask = ink(grey(clip(img, x0, y0, x1, y1)));
  let cols = stretches(columns(mask));
  if (cols.length > 1) { const [a, b] = cols[0]; if (stretches(rowsOf(mask, a, b)).length === 2 && b - a < .35 * (y1 - y0)) cols = cols.slice(1); }
  if (!cols.length) return null;
  const r = rowsOf(mask, cols[0][0], cols.at(-1)[1]), top = r.indexOf(1), end = r.lastIndexOf(1);
  return top < 0 ? null : [x0 + cols[0][0], y0 + top, x0 + cols.at(-1)[1], y0 + end + 1];
}
/* Where the value starts when it shares a line with its label. */
export function after(img, [x0, y0, x1, y1], text, head) {
  const r = stretches(columns(ink(grey(clip(img, x0, y0, x1, y1))))), guess = (x1 - x0) * (head + .5) / text.length;
  const gaps = r.slice(1).map((s, i) => [s[0] - r[i][1], s[0], (s[0] + r[i][1]) / 2]).filter(g => Math.abs(g[2] - guess) < .15 * (x1 - x0)).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return gaps.length ? x0 + gaps[0][1] : null;
}
export function measure(img) {
  const p = grey(img), { w, h, g } = p, r = rowsOf(ink(p), 0, w), top = r.indexOf(1), height = top < 0 ? 0 : r.lastIndexOf(1) - top + 1;
  if (height < 2 || w < 4) return { height: 0, contrast: 0, blur: 9 };
  const contrast = middle(g) - part(g, .01), calm = h > 4 ? h - 2 : h, slope = new Float32Array(calm * (w - 1)), at = (x, y) => (h > 4 ? (g[y * w + x] + g[(y + 1) * w + x] + g[(y + 2) * w + x]) / 3 : g[y * w + x]);
  for (let y = 0; y < calm; y++) for (let x = 0; x + 1 < w; x++) slope[y * (w - 1) + x] = Math.abs(at(x + 1, y) - at(x, y));
  return { height, contrast, blur: contrast / Math.max(part(slope, .99), .1) / height };
}
export const poor = q => [q.height < 10 && "The text is too small in the picture, so move closer", q.contrast < 50 && "The text is too faint, so use more light", q.blur > .25 && "The text is too blurry, so hold still and refocus"].filter(Boolean);
/* A border of the crop's own paper colour. */
export function padded({ w, h, d }, dx, dy) {
  const paper = [0, 1, 2].map(c => middle(d.filter((_, i) => i % 3 === c)) | 0), W = w + 2 * dx, out = new Uint8ClampedArray(W * (h + 2 * dy) * 3);
  for (let i = 0; i < out.length; i++) out[i] = paper[i % 3];
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 3, (y + 1) * w * 3), ((y + dy) * W + dx) * 3);
  return { w: W, h: h + 2 * dy, d: out };
}
/* The typical slope of the longer lines, and the page turned to undo it. */
export const tilted = found => { const a = found.filter(b => b.box[2] - b.box[0] > 3 * (b.box[3] - b.box[1])).map(b => b.angle); return a.length ? middle(a) : 0; };
export function turn({ w, h, d }, degrees) {
  const t = degrees * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), out = new Uint8ClampedArray(w * h * 3).fill(128);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x - w / 2 + .5, b = y - h / 2 + .5, X = a * c - b * s + w / 2 - .5, Y = a * s + b * c + h / 2 - .5, x0 = Math.floor(X), y0 = Math.floor(Y), f = X - x0, g = Y - y0;
    if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) continue;
    for (let k = 0; k < 3; k++) { const p = (y0 * w + x0) * 3 + k, q = p + w * 3; out[(y * w + x) * 3 + k] = Math.round((d[p] * (1 - f) + d[p + 3] * f) * (1 - g) + (d[q] * (1 - f) + d[q + 3] * f) * g); }
  }
  return { w, h, d: out };
}
