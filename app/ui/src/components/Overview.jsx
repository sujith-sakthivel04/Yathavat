/* The way in: what Yathavat checks, and one fictional specimen to try before opening the bench. */
import { memo, useState } from "react";
import { RECORDS, diff } from "../data/cases.js";
import { unicodeName } from "../data/names.js";
import { Fx, SAID, hex, pad, provenance } from "../lib.jsx";
import { Doors, Scores } from "./Explore.jsx";
import SpotIt from "./SpotIt.jsx";
import { Arrow } from "./marks.jsx";

const REC = RECORDS[0], D = diff(REC.source, REC.copy), FAULT = D.cols.find(c => c.s !== "exact");
/* One side of the specimen, with matching neighbours kept together. */
const runs = side => D.cols.reduce((out, c) => {
  const last = out.at(-1);
  if (c.s === "exact" && last?.s === "exact") last.t += c[side]; else out.push({ s: c.s, t: c[side], key: out.length });
  return out;
}, []);
const SOURCE = runs("a"), COPY = runs("b");

const STEPS = [
  ["Imprint", "The printed value, on its own sheet."],
  ["Codepoint", "Each character of the AI’s copy, held against it."],
  ["Ruling", "Accept, send to a person, or return nothing."],
];

function Specimen() {
  const [over, setOver] = useState(false), [pinned, setPinned] = useState(false), shown = over || pinned;
  const hover = on => e => { if (e.pointerType === "mouse") setOver(on); };
  return (
    <div className="b-paper b-proof">
      <Fx />
      <p className="b-sheetHead"><span>Recreated fictional sample</span><span>{provenance(REC).long}</span></p>
      <dl>
        <div><dt>Printed, {REC.field.toLowerCase()}</dt><dd className="u-val">{SOURCE.map(r => <span key={r.key} className={r.s === "exact" ? "" : "b-twin" + (shown ? " on" : "")}>{r.t}</span>)}</dd></div>
        <div><dt>AI copy</dt><dd className="u-val">{COPY.map(r => r.s === "exact" ? <span key={r.key}>{r.t}</span>
          : <button key={r.key} className={"b-flag " + r.s} aria-expanded={shown} aria-controls="b-proofRead" aria-label={`${r.t}, ${SAID[r.s]}. Show its codepoint offset`}
              onPointerEnter={hover(true)} onPointerLeave={hover(false)} onFocus={e => setOver(e.target.matches(":focus-visible"))} onBlur={() => setOver(false)} onClick={() => setPinned(x => !x)}><Fx />{r.t || "\u00a0"}</button>)}</dd></div>
      </dl>
      <p id="b-proofRead" className="b-proofRead" aria-live="polite">{shown
        ? <><b>Offset {pad(FAULT.at)} · {SAID[FAULT.s]}</b><span>Printed {hex(FAULT.a)} {unicodeName(FAULT.a)}</span><span>Copied {hex(FAULT.b)} {unicodeName(FAULT.b)}</span></>
        : <span>One letter of this copy is not the printed one. Point at the marked letter, or press it.</span>}</p>
    </div>
  );
}

const toSpot = () => document.getElementById("spot")?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });

export default memo(function Overview({ open, onDesk, onSpecimen, onTour, onGo }) {
  return (
    <>
      <div className="b-homeWords">
        <h1>Copied verbatim, <br />or merely close?</h1>
        <p className="b-lede">Yathavat holds printed source text against an AI’s copy, codepoint by codepoint. It never silently corrects a value: it accepts it, sends it to a person, or returns nothing.</p>
        <div className="b-actions">
          <button className="u-key primary" onClick={onTour}><Fx />Take the 2-minute tour<Arrow /></button>
          <button className="u-key ghost" onClick={onDesk}><Fx />Check a form</button>
          <button className="u-key ghost" onClick={toSpot}><Fx />Can you spot it?</button>
        </div>
        <ol className="b-preview" aria-label="How a value is checked">{STEPS.map(([name, what]) => <li key={name}><span>{name}</span><p>{what}</p></li>)}</ol>
      </div>
      <div className="b-homeProof">
        <Specimen />
        <button className="u-key ghost" onClick={onSpecimen}><Fx />Inspect full bench<Arrow /></button>
      </div>
      <Scores onGo={onGo} />
      <SpotIt onDesk={onDesk} open={open} />
      <Doors onGo={onGo} />
    </>
  );
});
