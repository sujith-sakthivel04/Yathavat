/* The lens: the sample picker, the codepoint waveform, and the two glyphs laid over each other. */
import { m } from "framer-motion";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { diff } from "../data/cases.js";
import { unicodeName } from "../data/names.js";
import { Alike, Differs, Exact, Loupe, Pending, Plumb, Stamp, Target } from "./marks.jsx";
import { pointerAllowed } from "../utils/pointerField.js";
import { Fx, GLIDE, Pill, SAID, VERDICT, glyph, hex, pad, provenance, scriptOf, utf8, worst } from "../lib.jsx";

/* ---------- sample picker ---------- */
export const JUDGED = { accept: Stamp, review: Loupe, abstain: Plumb };
const GRADED = { exact: Exact, confusable: Alike, mismatch: Differs };

export const Samples = memo(function Samples({ records, at, setAt, judged }) {
  const row = useRef(null);
  useEffect(() => {
    const box = row.current, on = box.querySelector("[aria-pressed=true]");
    if (on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 });
  }, [at, records.length]);
  const grades = useMemo(() => records.map(r => (r.state && r.state !== "done" ? null : worst(diff(r.source, r.copy)))), [records]);
  return <div ref={row} className="b-samples" role="group" aria-label="Records">{records.map((r, i) => {
    const v = judged[r.id], Icon = r.state === "failed" ? Differs : v ? JUDGED[v] : grades[i] ? GRADED[grades[i]] : Pending;
    return <button key={r.id} title={r.title} className="b-sample" aria-pressed={i === at} onClick={() => setAt(i)}>
      <Fx />
      {i === at && <Pill id="caseFrame" on={r.id} className="b-sampleOn" />}
      <Icon size={15} className={"u-ico " + (v || grades[i] || "")} aria-hidden="true" /><span>{r.title}</span>
      <small>{provenance(r).short} · {v ? VERDICT[v] : r.state === "failed" ? "Read failed" : grades[i] ? "Not judged" : "Reading"}</small></button>; })}</div>;
});

/* ---------- codepoint waveform ---------- */
const height = c => (c.s === "exact" ? 8 + ((c.a || c.b).codePointAt(0) % 17) : c.s === "confusable" ? 36 : 46);
const REACH = 5, TICKS = Array.from({ length: REACH * 2 + 1 }, (_, i) => i);
/* One bar per codepoint. A matching bar's height follows the codepoint's number; a fault stands taller. Bars of one grade share a path, so a long page is still a handful of elements. */
export const Waveform = memo(function Waveform({ d, sel, onPick }) {
  const box = useRef(null), n = Math.max(1, d.cols.length);
  const paths = useMemo(() => {
    const p = { exact: "", confusable: "", mismatch: "" }, every = Math.max(1, Math.ceil(n * 3 / Math.min(window.innerWidth, 900)));    // where bars would touch, only some matching ones are drawn; every fault always is
    d.cols.forEach((c, i) => {
      if (c.s === "exact" && i % every) return;
      const h = height(c);
      p[c.s] += `M${i + .5} ${50 - h}V${50 + h}`;
    });
    return p;
  }, [d, n]);
  const faults = useMemo(() => d.cols.flatMap((c, i) => (c.s === "exact" ? [] : [i])), [d]);
  const pick = e => {
    const r = box.current.getBoundingClientRect(), at = i => Math.abs((i + .5) / n * r.width - (e.clientX - r.left));
    let i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n)));
    if (r.width / n < 5) d.cols.forEach((c, k) => { if (c.s !== "exact" && at(k) < 6 && (d.cols[i].s === "exact" || at(k) < at(i))) i = k; });       // crowded bars: prefer the fault beside the pointer
    onPick(i);
  };
  const key = e => {
    const to = { ArrowRight: sel + 1, ArrowUp: sel + 1, ArrowLeft: sel - 1, ArrowDown: sel - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); onPick(Math.max(0, Math.min(n - 1, to)));
  };
  /* The ticks near the pointer stand up, like type under a loupe sliding along a rule. Only their transform changes. */
  const lift = useRef(null), frame = useRef(0);
  const settle = () => { cancelAnimationFrame(frame.current); lift.current?.removeAttribute("data-on"); };
  const rise = e => {
    if (!pointerAllowed(e) || !d.cols.length) return;
    const x = e.clientX;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = box.current.getBoundingClientRect(), mid = Math.floor((x - r.left) / r.width * n);
      [...lift.current.children].forEach((tick, k) => {
        const i = mid + k - REACH, col = d.cols[i];
        tick.style.opacity = col ? 1 : 0;
        if (!col) return;
        const near = (1 + Math.cos(Math.PI * (k - REACH) / (REACH + 1))) / 2;
        tick.className = col.s;
        tick.style.transform = `translateX(${((i + .5) / n * r.width).toFixed(1)}px) scaleY(${(height(col) / 50 * (1 + .45 * near)).toFixed(3)})`;
      });
      lift.current.setAttribute("data-on", "");
    });
  };
  useEffect(() => settle, [d]);
  const c = d.cols[sel];
  return (
    <div className="b-waveBox">
      <div className="u-well u-wave" ref={box} role="slider" tabIndex={0} aria-label="Codepoint waveform" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={sel}
        aria-valuetext={c ? `Offset ${c.at}, ${SAID[c.s]}` : "Empty"} onClick={d.cols.length ? pick : undefined} onKeyDown={key} onPointerMove={rise} onPointerLeave={settle}>
        <Fx />
        <i className="u-base" aria-hidden="true" />
        <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden="true">{["exact", "confusable", "mismatch"].map(k => <path key={k} className={k} d={paths[k]} style={{ strokeWidth: n > 400 ? 1.5 : 2.5 }} />)}</svg>
        <span ref={lift} className="u-lift" aria-hidden="true">{TICKS.map(k => <i key={k} />)}</span>
        {c && <m.span aria-hidden="true" className="u-cursor" layoutId="waveCursor" layoutDependency={sel + "/" + n} transition={GLIDE} style={{ left: `${(sel + .5) / n * 100}%` }} />}
      </div>
      <div className="b-waveFoot"><span className="u-lab">Offset <b>{c ? pad(c.at) : "–"}</b> of {d.codepoints}</span>
        <button className="u-key small" onClick={() => onPick(faults.find(i => i > sel) ?? faults[0])} disabled={!faults.length}><Fx /><Target size={14} />Next fault</button></div>
    </div>
  );
});

/* ---------- glyph overlay ---------- */
const Big = ({ c }) => (c ? <span className={glyph(c).length > 2 ? "small" : ""}>{glyph(c)}</span> : <i>absent</i>);
const code = c => (c ? hex(c) : "ABSENT");
const named = c => (c ? unicodeName(c) ?? "Name not in the built-in table" : "No character here");
export const Grade = ({ c }) => <span className={"u-tag " + (c?.s || "exact")}>{!c ? "No signal" : c.s === "exact" ? "= Exact" : c.s === "confusable" ? "≈ Confusable" : "≠ Mismatch"}</span>;

/* Source left of the divider in steel, AI copy right of it in the colour of its grade. Dragging the divider shows one, then the other, in the same spot. */
export const Lens = memo(function Lens({ c }) {
  const start = c && !c.a ? 28 : c && !c.b ? 72 : 50, [wipe, setWipe] = useState(start), tone = c?.s || "exact";
  useEffect(() => setWipe(start), [c]);       // half and half, or off to one side so that a lone character shows whole
  const rows = [["Name", named(c?.a), named(c?.b)], ["Hex", c?.a ? hex(c.a) : "absent", c?.b ? hex(c.b) : "absent"],
    ["Script", c?.a ? scriptOf(c.a) : "–", c?.b ? scriptOf(c.b) : "–"], ["UTF-8", c?.a ? utf8(c.a).join(" ") : "0 bytes", c?.b ? utf8(c.b).join(" ") : "0 bytes"]];
  return (
    <div className="u-lensBox">
      <div className={"u-well u-overlay " + tone}>
        <Fx />
        <div className="u-layer source" style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }}><Big c={c?.a} /></div>
        <div className="u-layer copy" style={{ clipPath: `inset(0 0 0 ${wipe}%)` }}><Big c={c?.b} /></div>
        <i className="u-divide" style={{ left: wipe + "%" }} aria-hidden="true" />
        <span className="u-side left">SOURCE · {code(c?.a)}</span><span className="u-side right">AI COPY · {code(c?.b)}</span>
        <input type="range" min="0" max="100" value={wipe} aria-label="Overlay divider: the source is left of it and the AI copy right of it" aria-valuetext={`${wipe}% source, ${100 - wipe}% AI copy`} onChange={e => setWipe(Number(e.target.value))} />
      </div>
      <table className={"u-chars " + tone}>
        <thead><tr><th scope="col"><span className="u-hide">Property</span></th><th scope="col" className="source">Source {c?.a ? pad(c.at) : ""}</th><th scope="col" className="copy">AI copy {c?.b ? pad(c.bt) : ""}</th></tr></thead>
        <tbody>{rows.map(([what, a, b]) => <tr key={what}><th scope="row">{what}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
      </table>
    </div>
  );
});
