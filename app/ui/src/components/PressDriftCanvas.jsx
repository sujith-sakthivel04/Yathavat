/* Loose movable type and proofreader's marks drifting behind the workspace. Decoration only: it reads nothing, changes nothing and takes no clicks.
   It takes its colours from the theme, fades out before it reaches any words, stops while the page is hidden and holds still with reduced motion. */
import { memo, useEffect, useRef } from "react";

const REACH = 140;                 // how near the pointer has to come before a piece shies away, in pixels
const LIFE = .9;                   // how long a puff of type lasts, in seconds
const DEVA = '"Noto Sans Devanagari", sans-serif', MONO = '"IBM Plex Mono", monospace';

/* The type case. Look-alikes keep the app's colour meaning: the Latin letter is the exact one, its Cyrillic twin the one to watch. */
const CASE = {
  deva: ["य", "थ", "व", "र", "स", "ा", "ि"].map((text, i) => ({ text, family: DEVA, weight: 500, tone: i % 3 ? "ink" : "primary" })),
  latin: ["a", "e", "o", "0", "O"].map(text => ({ text, family: MONO, weight: 600, tone: "exact" })),
  cyrillic: ["а", "е", "о"].map(text => ({ text, family: MONO, weight: 600, tone: "confusable" })),
  tag: ["U+0915", "U+0430", "ZWNJ"].map(text => ({ text, family: MONO, weight: 400, tone: "muted" })),
  mark: ["cross", "topLeft", "bottomRight", "dot", "dash"].map((text, i) => ({ text, tone: i % 2 ? "muted" : "primary" })),
};
/* The first twenty-three hold every piece of the case once, so a phone's smaller set still has all of them. */
const ORDER = "deva latin mark cyrillic deva tag latin mark deva cyrillic latin deva mark tag deva latin mark deva cyrillic latin deva tag mark".split(" ");
const TOKENS = { primary: "--accent-primary", confusable: "--accent-confusable", exact: "--accent-exact", ink: "--ink-primary", muted: "--ink-muted" };

/* The same numbers on every visit, so the still composition is one composition. */
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function makePieces(count, rand = seeded(1915)) {
  const used = {};
  return Array.from({ length: count }, (_, i) => {
    const kind = ORDER[i % ORDER.length], from = CASE[kind], type = from[(used[kind] = (used[kind] ?? -1) + 1) % from.length];
    const depth = .35 + rand() * .65, side = i % 2 ? 1 : -1;
    const size = kind === "tag" ? 11.5 + depth * 1.5 : kind === "mark" ? 9 + depth * 14 : 16 + depth * 24;
    return { ...type, kind, depth, size,
      u: .5 + side * .5 * Math.sqrt(rand()),          // more of them toward the margins than the middle
      v: ((i * 29) % count + rand()) / count,         // spread down the screen
      phase: rand() * 6.283, sway: 8 + rand() * 18, bob: 5 + rand() * 11, pace: .16 + rand() * .22, rise: (4 + rand() * 7) * depth,
      tilt: .1 + rand() * .25, spin: kind === "mark" ? (rand() - .5) * .3 : 0, alpha: .14 + depth * .34,
      r: size * .8, x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0 };
  });
}

/* How far a point is from the nearest block of words. Each zone is [left, top, right, bottom]. */
export function clearance(x, y, zones) {
  let best = Infinity;
  for (const z of zones) {
    const dx = Math.max(z[0] - x, 0, x - z[2]), dy = Math.max(z[1] - y, 0, y - z[3]);
    best = Math.min(best, dx * dx + dy * dy);
    if (!best) break;
  }
  return Math.sqrt(best);
}

/* Anything that does something when pressed, and every solid panel. A press anywhere else is on the open bench. */
const BUSY = "button,a,input,select,textarea,label,summary,dialog,[role=slider],[tabindex],[contenteditable],.b-head,.b-bay,.b-run,.b-paper,.b-side,.u-well,.u-drop,.u-draw,.u-crop";
const HIDING = ".b-bay,.b-paper,.b-side,.u-well,svg";       // solid surfaces cover the canvas anyway

/* Every line of words that sits straight on the bench, in page coordinates. */
function words(root) {
  const zones = [], range = document.createRange(), up = window.scrollY;
  const add = r => r.width && r.height && zones.push([r.left, r.top + up, r.right, r.bottom + up]);
  for (const part of root.querySelectorAll(":scope > main, :scope > footer, :scope > .b-standin")) {
    const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (!node.data.trim() || node.parentElement.closest(HIDING)) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) add(r);
    }
    for (const el of part.querySelectorAll("button, input, select")) if (!el.closest(HIDING)) add(el.getBoundingClientRect());
  }
  return zones;
}

function paint(ctx, p, colour) {
  ctx.fillStyle = ctx.strokeStyle = colour;
  const s = p.size;
  if (p.kind === "mark") {
    ctx.lineWidth = 1.25; ctx.lineCap = "square"; ctx.beginPath();
    if (p.text === "dot") { ctx.arc(0, 0, s * .16, 0, 6.283); ctx.fill(); return; }
    const h = s / 2;
    if (p.text === "cross") { ctx.moveTo(-h, 0); ctx.lineTo(h, 0); ctx.moveTo(0, -h); ctx.lineTo(0, h); }
    else if (p.text === "topLeft") { ctx.moveTo(-h, h); ctx.lineTo(-h, -h); ctx.lineTo(h, -h); }
    else if (p.text === "bottomRight") { ctx.moveTo(-h, h); ctx.lineTo(h, h); ctx.lineTo(h, -h); }
    else { ctx.moveTo(-h, 0); ctx.lineTo(h, 0); }
    ctx.stroke(); return;
  }
  ctx.font = `${p.weight} ${s}px ${p.family}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (p.kind === "tag") {
    const w = ctx.measureText(p.text).width + 12, h = s + 9;
    ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h);
  }
  ctx.fillText(p.text, 0, p.kind === "tag" ? .5 : 0);
}

export default memo(function PressDriftCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext("2d"), root = canvas.parentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)"), fine = window.matchMedia("(pointer: fine)");
    const colour = {}, rand = seeded(Date.now() | 0);
    const state = { pieces: [], bursts: [], zones: [], running: false };
    canvas.drift = state;       // for looking at from the console and from tests
    let W = 0, H = 0, dpr = 1, raf = 0, last = 0, clock = 0, measured = 0, pointer = null, press = null, queued = 0;

    const readColours = () => { const s = getComputedStyle(document.documentElement); for (const k in TOKENS) colour[k] = s.getPropertyValue(TOKENS[k]).trim(); };
    const measure = () => { for (const p of state.pieces) if (p.kind !== "mark") { ctx.font = `${p.weight} ${p.size}px ${p.family}`; p.r = Math.hypot(ctx.measureText(p.text).width + (p.kind === "tag" ? 12 : 0), p.size * 1.4) / 2; } };
    const resize = () => {
      W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const count = W < 768 ? ORDER.length : 44;
      if (state.pieces.length !== count) { state.pieces = makePieces(count); measure(); }
    };

    /* Where each piece is: its own slow lane, plus however far the pointer has pushed it off. */
    const place = scroll => {
      for (const p of state.pieces) {
        const span = H + 120, lane = p.v * span - clock * p.rise - scroll * p.depth * .22;
        p.x = p.u * W + Math.sin(clock * p.pace + p.phase) * p.sway + p.ox;
        p.y = ((lane % span) + span) % span - 60 + Math.sin(clock * p.pace * 1.7 + p.phase * 2) * p.bob + p.oy;
      }
    };
    const push = dt => {
      for (const p of state.pieces) {
        let ax = -18 * p.ox - 3.2 * p.vx, ay = -18 * p.oy - 3.2 * p.vy;       // a loose spring back to the lane, loose enough to bounce
        if (pointer) {
          const dx = p.x - pointer.x, dy = p.y - pointer.y, d = Math.hypot(dx, dy) || 1;
          if (d < REACH) { const f = (1 - d / REACH) ** 2 * 1900; ax += (dx - dy * .45) / d * f; ay += (dy + dx * .45) / d * f; }       // away, with a little swirl
        }
        p.vx += ax * dt; p.vy += ay * dt; p.ox += p.vx * dt; p.oy += p.vy * dt;
      }
      for (const b of state.bursts) { const slow = Math.exp(-2.6 * dt); b.age += dt; b.vx *= slow; b.vy = b.vy * slow + 70 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; }
      state.bursts = state.bursts.filter(b => b.age < LIFE);
    };

    const stamp = (p, x, y, turn, alpha) => {
      const c = Math.cos(turn) * dpr, s = Math.sin(turn) * dpr;
      ctx.setTransform(c, s, -s, c, x * dpr, y * dpr);
      ctx.globalAlpha = alpha;
      paint(ctx, p, colour[p.tone]);
    };
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const up = window.scrollY;
      for (const p of state.pieces) {
        const room = clearance(p.x, p.y + up, state.zones) - p.r;       // nothing is drawn once a piece would touch words
        const alpha = p.alpha * Math.max(0, Math.min(1, room / 28));
        if (alpha > .01) stamp(p, p.x, p.y, Math.sin(clock * p.pace * 1.3 + p.phase) * p.tilt + clock * p.spin, alpha);
      }
      for (const b of state.bursts) stamp(b, b.x, b.y, b.turn, .8 * (1 - b.age / LIFE) ** 1.4);
    };

    const paintStill = () => {       // one calm composition: no drift, no scroll coupling, redrawn only when the words or colours change
      clock = 0; state.bursts = [];
      for (const p of state.pieces) p.ox = p.oy = p.vx = p.vy = 0;
      state.zones = words(root); place(0); draw();
    };
    const frame = at => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(.05, (at - last) / 1000) : 0;
      last = at; clock += dt;
      if (at - measured > 300) { state.zones = words(root); measured = at; }
      place(window.scrollY); push(dt); draw();
    };
    const run = () => {
      cancelAnimationFrame(raf); raf = 0; last = 0; measured = 0; state.running = false;
      if (document.hidden) return;
      if (still.matches) { pointer = press = null; paintStill(); return; }
      state.running = true; raf = requestAnimationFrame(frame);
    };
    const changed = () => {       // another view, new text or a new size
      measured = 0;
      if (still.matches) queued ||= requestAnimationFrame(() => { queued = 0; paintStill(); });
    };

    const puff = (x, y) => {
      const many = 6 + Math.floor(rand() * 3), first = rand() * 6.283;
      for (let i = 0; i < many; i++) {
        const from = i % 2 ? CASE.mark : CASE[["deva", "latin", "cyrillic"][Math.floor(rand() * 3)]], type = from[Math.floor(rand() * from.length)];
        const way = first + i / many * 6.283 + (rand() - .5) * .5, speed = 130 + rand() * 130;
        state.bursts.push({ ...type, kind: i % 2 ? "mark" : "deva", size: i % 2 ? 9 + rand() * 7 : 15 + rand() * 11, x, y, vx: Math.cos(way) * speed, vy: Math.sin(way) * speed - 40, turn: 0, spin: (rand() - .5) * 12, age: 0 });
      }
      if (state.bursts.length > 48) state.bursts.splice(0, state.bursts.length - 48);
    };
    const move = e => { pointer = !still.matches && fine.matches && e.pointerType !== "touch" ? { x: e.clientX, y: e.clientY } : null; };
    const down = e => {
      press = null;
      if (still.matches || e.button !== 0 || e.target.closest?.(BUSY)) return;
      if (e.pointerType === "touch") press = { id: e.pointerId, x: e.clientX, y: e.clientY };       // a finger may be starting to scroll, so wait and see
      else puff(e.clientX, e.clientY);
    };
    const lift = e => { if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) puff(e.clientX, e.clientY); press = null; };
    const forget = () => { press = null; };
    const gone = () => { pointer = null; };
    const onResize = () => { resize(); changed(); if (!still.matches) draw(); };
    const scrolled = () => { if (still.matches) changed(); };

    readColours(); resize(); run();
    const theme = new MutationObserver(() => { readColours(); draw(); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const views = new MutationObserver(changed);
    views.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
    const sizes = new ResizeObserver(changed);
    sizes.observe(root);
    document.fonts.load(`500 24px ${DEVA}`, "य").catch(() => {});
    document.fonts.load(`600 24px ${MONO}`, "а").catch(() => {});
    document.fonts.ready.then(() => { measure(); changed(); });
    const passive = { passive: true };
    const listening = [[window, "pointermove", move], [window, "pointerdown", down], [window, "pointerup", lift], [window, "pointercancel", forget], [window, "blur", gone],
      [document.documentElement, "pointerleave", gone], [window, "resize", onResize], [window, "scroll", scrolled], [document, "visibilitychange", run], [still, "change", run]];
    for (const [at, name, fn] of listening) at.addEventListener(name, fn, passive);
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(queued);
      theme.disconnect(); views.disconnect(); sizes.disconnect();
      for (const [at, name, fn] of listening) at.removeEventListener(name, fn, passive);
    };
  }, []);
  return <canvas ref={ref} className="b-drift" aria-hidden="true" />;
});
