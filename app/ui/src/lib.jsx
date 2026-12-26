/* Small things more than one screen needs: describing a codepoint, drawing a diffed text, the sliding pill and the click sound. */
import { m, useScroll, useTransform } from "framer-motion";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { skeleton } from "./data/cases.js";
import { pieces, trailingSpaces } from "./data/reveal.js";

/* ---------- describing one codepoint ---------- */
const SCRIPTS = ["Latin", "Devanagari", "Cyrillic", "Greek", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada", "Malayalam", "Arabic", "Hebrew", "Han", "Common", "Inherited"].map(s => [s, new RegExp(`\\p{Script=${s}}`, "u")]);
export const scriptOf = c => SCRIPTS.find(([, re]) => re.test(c))?.[0] || "Other";
export const hex = c => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
export const utf8 = c => [...new TextEncoder().encode(c)].map(b => b.toString(16).toUpperCase().padStart(2, "0"));
const NAMED = { " ": "SP", "\n": "LF", "\t": "TAB", "\u00a0": "NBSP", "\u200b": "ZWSP", "\u200c": "ZWNJ", "\u200d": "ZWJ" };
export const glyph = c => NAMED[c] || (/\p{Cf}|\p{Zs}|\p{Cc}/u.test(c) ? "CTL" : /\p{M}/u.test(c) ? "\u25cc" + c : c);
export const pad = n => String(n).padStart(3, "0");
export const SAID = { exact: "Exact", confusable: "Confusable", mismatch: "Mismatch" };
export const VERDICT = { accept: "Accept", review: "Send to person", abstain: "Return nothing" };
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const worst = d => (d.mismatch ? "mismatch" : d.confusable ? "confusable" : "exact");

/* Where a record's two texts came from. Every screen that shows one says so. */
export const provenance = (rec, standin) => rec.kind === "recorded" ? { short: "Recorded", long: "Recorded, real Patram 1.5" }
  : rec.kind === "live" ? { short: "Live", long: "Live, real Patram 1.5" }
  : rec.kind === "standin" || (rec.kind !== "demo" && standin) ? { short: "Stand-in", long: "Stand-in answer, fake" }
  : { short: "Demo", long: "Demo record, we wrote it" };

/* The layer a button or surface is lit from: a warm glow that follows the pointer. utils/pointerField.js says where it is. Decoration only. */
export const Fx = () => <i className="fx" aria-hidden="true" />;

/* ---------- motion ---------- */
/* Shared layout animation (layoutId) is in domMax, so LazyMotion loads domMax. It moves elements with transforms only. */
export const SLIDE = { type: "spring", stiffness: 520, damping: 40, mass: .8 }, GLIDE = { type: "spring", stiffness: 700, damping: 46, mass: .7 };
/* How far down the page is, 0 to 1. Worked out from the scroll position, so a page too short to scroll reads 0, not 1. */
export function useScrolled() {
  const { scrollY } = useScroll();
  return useTransform(scrollY, y => { const room = document.documentElement.scrollHeight - window.innerHeight; return room > 0 ? Math.min(1, Math.max(0, y / room)) : 0; });
}
export const Pill = ({ id, on, className, spring = SLIDE }) => <m.span aria-hidden="true" layoutId={id} layoutDependency={on} transition={spring} className={className} style={{ borderRadius: 999 }} />;

/* ---------- a diffed text ---------- */
/* One side of the diff. Matching neighbours share one span, and only a changed or confusable codepoint gets its own. */
export const VIEWS = ["Rendered", "Codepoints", "Skeleton"];
export const seen = (t, view) => (view === "Codepoints" ? [...t].map(hex).join(" ") + " " : view === "Skeleton" ? skeleton(t) : t);
/* Which codepoint of a run of matching text was clicked. The text stays in one span, so the browser is asked where the pointer is. */
function clicked(e, view) {
  const piece = e.target.closest?.("[data-o]"), from = piece ? Number(piece.dataset.o) : 0;       // with hidden marks shown, a run is cut into pieces
  if (piece?.tagName === "B") return from;
  const node = (piece || e.currentTarget).firstChild, spot = document.caretPositionFromPoint?.(e.clientX, e.clientY), old = spot ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if ((spot?.offsetNode ?? old?.startContainer) !== node) return from;
  let n = spot ? spot.offset : old.startOffset;
  if (n > 0) {
    const r = document.createRange();
    r.setStart(node, n - 1); r.setEnd(node, n);
    if (r.getBoundingClientRect().right > e.clientX) n--;          // the nearest gap was after the letter under the pointer
  }
  const before = node.textContent.slice(0, n);
  return from + (view === "Codepoints" ? before.split(" ").length - 1 : Math.min([...before].length, [...node.textContent].length - 1));
}
export const Runs = memo(function Runs({ d, side, sel, onPick, view = VIEWS[0], marks = false }) {
  const runs = useMemo(() => {
    const out = [];
    d.cols.forEach((c, i) => {
      const last = out.at(-1), run = { s: c.s, t: c[side], c: c[side], i };
      if (c.s === "exact" && last?.s === "exact") { last.t += c.a; return; }
      if (view !== "Codepoints" && c.s !== "exact" && last?.s === "exact" && /^\p{M}/u.test(run.t)) {          // a matra can't be drawn alone, so its letter is marked with it
        const base = last.t.match(/\P{M}\p{M}*$/u)?.[0] || "";
        last.t = last.t.slice(0, last.t.length - base.length); run.t = base + run.t;
      }
      out.push(run);
    });
    return out;
  }, [d, side, view]);
  const show = marks && view === "Rendered", trail = useMemo(() => (show ? trailingSpaces(d.cols.map(c => c[side]).join("")) : null), [d, side, show]);
  const xray = (text, start) => { let before = 0; for (let k = 0; k < start; k++) if (d.cols[k][side]) before++;
    return pieces(text, o => trail.has(before + o)).map(p => p.token ? <b key={p.o} data-o={p.o} className="u-tok">{p.t}</b> : <span key={p.o} data-o={p.o}>{p.t}</span>); };
  return runs.map(r => r.s === "exact" ? <span key={r.i} onClick={e => onPick(r.i + clicked(e, view))}>{show ? xray(r.t, r.i) : seen(r.t, view)}</span>
    : <span key={r.i} className={`u-run ${r.s}${r.t ? "" : " void"}${r.i === sel ? " on" : ""}`} title={r.t ? `${hex(r.c)}, ${SAID[r.s]}` : "Nothing here"} onClick={() => onPick(r.i)}>{!r.t ? "\u00a0" : view === "Codepoints" ? hex(r.c) : show ? xray(r.t, r.i) : r.t === "\n" ? "\u21b5\n" : seen(r.t, view) || "\u00a0"}{view === "Codepoints" && " "}</span>);
});

/* ---------- sound ---------- */
/* A tiny detent click. Silent until switched on, and no audio starts before that. */
export function useDetent() {
  const [on, setOn] = useState(false), ctx = useRef(null), live = useRef(false);
  const beep = useCallback((hz = 1900) => {
    const a = ctx.current;
    if (!live.current || !a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = "triangle"; o.frequency.setValueAtTime(hz, t); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + .035);
  }, []);
  const toggle = useCallback(() => {
    live.current = !live.current;
    if (live.current) { try { ctx.current ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.current.resume(); } catch { live.current = false; } }
    setOn(live.current); beep();
  }, [beep]);
  useEffect(() => () => { ctx.current?.close(); ctx.current = null; }, []);
  return { on, toggle, beep };
}
