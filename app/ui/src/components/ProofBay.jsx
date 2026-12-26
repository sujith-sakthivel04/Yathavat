/* The instrument of the name test: the printed source under an inspection lamp, and beneath it the AI's copy, the glyph lens and the verdict. */
import { m, useReducedMotion } from "framer-motion";
import { memo, useState } from "react";
import { skeleton } from "../data/cases.js";
import { Fx, Pill, Runs, VIEWS, glyph, hex, pad, plural, scriptOf } from "../lib.jsx";
import { Grade, Lens, Samples, Waveform } from "./GlyphLens.jsx";
import { Caliper } from "./marks.jsx";

export const ViewSwitch = ({ view, onView, id = "viewPill" }) => (
  <div className="b-views" role="group" aria-label="Show text as">{VIEWS.map(v => <button key={v} aria-pressed={v === view} onClick={() => onView(v)}><Fx />{v === view && <Pill id={id} on={view} className="b-viewPill" />}<span>{v}</span></button>)}</div>
);

export const MarksToggle = ({ marks, onMarks }) => (
  <button className="b-marks" aria-pressed={marks} title="Show hidden and combining marks. Holding Alt does the same." onClick={onMarks}><Fx /><Caliper size={13} />Marks</button>
);

/* What the sheet on the stage is. None of them is the scanned original unless the person switches to the form image. */
const sheet = rec => rec.kind === "recorded" ? "Recreated from recorded pilot page " + rec.page : rec.kind === "live" || rec.kind === "standin" ? "Recreated from the name you typed" : "Recreated fictional sample";

function Printed({ rec, d, view, sel, onPick, marks }) {
  if (view === "Codepoints") return (
    <div className="u-codes">{d.cols.slice(0, 400).map((c, i) => c.a
      ? <button key={i} className={`u-code ${c.s}${i === sel ? " on" : ""}`} onClick={() => onPick(i)}><Fx /><small>{pad(c.at)}</small><b>{glyph(c.a)}</b><span>{hex(c.a)}</span></button> : null)}</div>
  );
  if (view === "Skeleton") {
    const a = skeleton(rec.source), b = skeleton(rec.copy), same = a === b;
    return (
      <div className="u-skel">
        <span>Source skeleton</span><p className="u-val">{a || "(blank)"}</p>
        <span>AI copy skeleton</span><p className="u-val">{b || "(blank)"}</p>
        <p className={"b-mono " + (same ? (rec.source === rec.copy ? "exact" : "confusable") : "mismatch")}>{!same ? "The skeletons differ, so this is more than a look-alike." : rec.source === rec.copy ? "The skeletons match, and so do the codepoints." : "The skeletons match, but the codepoints don’t. The two look the same and aren’t."}</p>
      </div>
    );
  }
  return (
    <dl className="u-form">
      {rec.rows?.[0] && <div><dt>{rec.rows[0][0]}</dt><dd>{rec.rows[0][1]}</dd></div>}
      <div className="on"><dt>{rec.field}</dt><dd className="u-val">{rec.source ? <Runs d={d} side="a" sel={sel} onPick={onPick} marks={marks} /> : "(blank)"}</dd></div>
      {rec.rows?.[1] && <div><dt>{rec.rows[1][0]}</dt><dd>{rec.rows[1][1]}</dd></div>}
    </dl>
  );
}

export default memo(function ProofBay({ records, at, setAt, judged, rec, source, d, view, onView, sel, onPick, onCheck, verdict, marks, onMarks }) {
  const [rake, setRake] = useState(-12), [asked, setAsked] = useState(""), image = rec.picture && asked === rec.id, busy = rec.state && rec.state !== "done", c = d.cols[sel], still = useReducedMotion();
  return (
    <section className="b-bay" aria-label="Proofing bay">
      <div className="b-controls">
        <div className="b-controlRow">
          <h2>Source evidence</h2>
          <label className="b-rakeCtl" title="Simulated light on this screen. It changes nothing that was read."><span>Raking light</span><input type="range" min="-30" max="30" value={rake} aria-valuetext={`${rake} degrees, simulated`} onChange={e => setRake(Number(e.target.value))} /><b>{rake > 0 ? "+" : ""}{rake}°</b></label>
          <MarksToggle marks={marks} onMarks={onMarks} />
          <ViewSwitch view={view} onView={onView} />
        </div>
        <Samples records={records} at={at} setAt={setAt} judged={judged} />
      </div>

      <div className="b-stage" style={{ "--rake": rake }}>
        <div className="b-tilt">
        <m.div key={rec.id + (image ? "/image" : "")} className={"b-paper b-specimen" + (image ? " photo" : "")} initial={still ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .15, ease: "easeOut" }}>
          <Fx />
          <p className="b-sheetHead"><span>{image ? "The form image that was read, fictional" : sheet(rec)}</span><span>{source.long}</span></p>
          {image ? <img src={rec.picture} alt="The form that was read" /> : <Printed rec={rec} d={d} view={view} sel={sel} onPick={onPick} marks={marks} />}
          <i className="b-rake" aria-hidden="true" />
        </m.div>
        </div>
        <p className="b-stageFoot"><span>{rec.origin}</span>{rec.picture && <button onClick={() => setAsked(image ? "" : rec.id)}><Fx />{image ? "Show the recreated sample" : "Show the form image"}</button>}</p>
      </div>

      <div className="b-strip">
        <section className="b-read" aria-label="AI extraction">
          <h3>AI extraction</h3>
          <div className="u-well b-copy"><Fx /><p className={"u-val " + view}>{rec.state === "failed" ? "The read failed" : busy ? "Reading" : rec.copy ? <Runs d={d} side="b" sel={sel} onPick={onPick} view={view} marks={marks} /> : "(blank)"}</p></div>
          <dl className="b-counts"><div><dt>Codepoints</dt><dd>{d.codepoints}</dd></div><div className="exact"><dt>Exact</dt><dd>{d.exact}</dd></div><div className="confusable"><dt>Confusable</dt><dd>{d.confusable}</dd></div><div className="mismatch"><dt>Mismatch</dt><dd>{d.mismatch}</dd></div></dl>
          <p className="u-lab">Script: <b>{c?.a ? scriptOf(c.a) : "none"}</b> to <b>{c?.b ? scriptOf(c.b) : "none"}</b>{d.confusable + d.mismatch ? `, ${plural(d.confusable + d.mismatch, "fault")}` : ""}</p>
          <Waveform d={d} sel={sel} onPick={onPick} />
          {rec.check && <button className="u-key small" onClick={() => onCheck(rec.check)}><Fx />See what Yathavat decides</button>}
        </section>
        <section className="b-lens" aria-label="Glyph lens">
          <Fx />
          <header><h3>Glyph lens</h3><Grade c={c} /></header>
          <Lens c={c} />
        </section>
        {verdict}
      </div>
    </section>
  );
});
