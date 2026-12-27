/* Pieces the desk screens share: a page with a box around every field, and the close look at one value. */
import { useRef, useState } from "react";
import Camera from "./Camera.jsx";
import { Fx, plural } from "../lib.jsx";
import { Alike, Exact, Pending, Slip } from "../components/marks.jsx";
import { FROM, TAG, plainReason, voice } from "./words.js";
import { TryIt } from "../page.jsx";

export const MARK = { accept: Exact, review: Alike, abstain: Slip, job_error: Pending };
export const From = ({ from }) => <span className="u-from" title={FROM[from].long}>{FROM[from].short}</span>;
export const Tag = ({ outcome }) => { const Icon = MARK[outcome] || Pending; return <span className={"u-tag d-tag " + (outcome || "")}><Icon size={12} />{TAG[outcome] || "Reading"}</span>; };
export const count = sheet => ["accept", "review", "abstain"].map(k => [k, sheet.fields.filter(f => (f.outcome || "") === k || (k === "review" && f.outcome === "job_error")).length]);
export const tally = sheet => count(sheet).filter(([, n]) => n).map(([k, n]) => `${n} ${TAG[k].toLowerCase()}`).concat(plural(warned(sheet), "warning")).filter(x => x[0] !== "0").join(", ") || (sheet.fields.length ? "Reading" : "No label found");
const warned = s => (s.warnings?.length || 0) + s.fields.reduce((n, f) => n + (f.warnings?.length || 0), 0);

/* The page as it was read. Every field has a box: around the value, or around its label when nothing is printed there. */
export function PageMap({ sheet, sel, onPick, children, says = f => TAG[f.outcome] || "reading" }) {
  const [w, h] = sheet.size || [1, 1], at = ([x0, y0, x1, y1], pad) => ({ left: `${(x0 - pad) / w * 100}%`, top: `${(y0 - pad) / h * 100}%`, width: `${(x1 - x0 + 2 * pad) / w * 100}%`, height: `${(y1 - y0 + 2 * pad) / h * 100}%` });
  return (
    <div className="b-paper d-page"><img src={sheet.image} alt={`The page: ${sheet.name}`} />
      {sheet.size && sheet.fields.map((f, i) => { const spot = f.box || f.near, Icon = MARK[f.outcome] || Pending; return spot && (
        <button key={f.key} className={`d-box ${f.outcome || ""}${f.box ? "" : " empty"}`} style={at(spot, w / 130)} aria-pressed={f.key === sel} aria-label={`${f.name}: ${says(f)}`} onClick={() => onPick(f.key)}>
          <span>{i + 1}<Icon size={11} /></span></button>); })}{children}</div>
  );
}

/* Two readings of one value, letter over letter. */
function Letters({ grid, from }) {
  return <div className="d-letters" role="img" aria-label={grid.map(r => `${voice(r.who, from)}: ${r.cells.map(c => c.c).join("")}`).join(". ")}>{grid.map((r, i) => <div key={i}><span className="u-lab">{i ? "OCR reader" : FROM[from].who}</span>
    <p>{r.cells.map((c, k) => <b key={k} className={c.s === "differs" ? "off" : c.s === "missing" ? "gap" : ""}>{c.c === " " ? "\u00a0" : c.c || "\u00a0"}</b>)}</p></div>)}</div>;
}

export function Crop({ field }) {
  return field.image && <div className="u-crop d-crop"><img src={field.image} alt="The printed value, enlarged" />{field.doubt && <i style={{ left: field.doubt[0] * 100 + "%", width: (field.doubt[1] - field.doubt[0]) * 100 + "%" }} />}</div>;
}

/* What each reader saw and why the value was accepted, held or left empty. */
export function FieldProof({ field: f, children }) {
  if (f.state !== "done") return <section className="d-proof"><header><h2>{f.name}</h2><Tag /></header><p className="u-dim" role="status">{f.state === "reading" ? `${FROM[f.from].who} is reading this field.` : "Waiting for its turn."}</p></section>;
  const say = t => voice(plainReason(t), f.from), known = f.checks.some(c => c.ok === false);
  return (
    <section className="d-proof" aria-label={f.name}>
      <header><h2>{f.name}</h2><Tag outcome={f.outcome} /></header>
      <p className="u-lab">{FROM[f.from].long}</p>
      <Crop field={f} />
      {f.grid ? <Letters grid={f.grid} from={f.from} /> : <p className="u-val d-value">{f.value || f.answer || "Nothing printed"}</p>}
      {f.doubt_text && <p className="u-note mismatch">{voice(f.doubt_text, f.from)}</p>}
      <dl className="u-spec">{f.checks.map(c => [<dt key={c.name}>{c.name}</dt>, <dd key={c.name + "v"} className={c.ok === null ? "" : c.ok ? "exact" : "confusable"}>{voice(plainReason(c.text), f.from)}</dd>])}</dl>
      {!known && f.outcome !== "accept" && <p className="u-dim">{f.reasons.map(say).join(". ")}.</p>}
      {f.warnings?.map(w => <p key={w} className="u-note confusable">Worth a look: {w}. The value is still copied as printed.</p>)}
      {children}
    </section>
  );
}

/* Choosing a picture: from files, by dropping it, or with the camera. */
const TYPES = ["image/png", "image/jpeg", "image/webp"], LIMIT = 10 * 1024 * 1024;
export function Picker({ onFiles, onFault, many, pdf, disabled, label = "Choose a page", chosen }) {
  const native = useRef(null), [open, setOpen] = useState(false), ok = pdf ? [...TYPES, "application/pdf"] : TYPES;
  const take = list => {
    const files = [...list].slice(0, many || 1);
    if (!files.length) return;
    if (files.some(f => !ok.includes(f.type))) return onFault(pdf ? "Use PNG, JPEG or WebP pictures, or a PDF." : "Use a PNG, JPEG or WebP picture of one page.");
    if (files.some(f => f.size > LIMIT)) return onFault("A file is over 10 MB. Try a smaller photo.");
    onFault(list.length > files.length ? `Only the first ${plural(files.length, "page")} will be checked.` : ""); onFiles(files);
  };
  const grab = e => { take(e.target.files); e.target.value = ""; };
  return (
    <div className="d-picker"><label className="u-well d-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!disabled) take(e.dataTransfer.files); }}>
      <input type="file" accept={ok.join()} multiple={many > 1} disabled={disabled} onChange={grab} /><span>{chosen || label}</span><small>{pdf ? "PNG, JPEG, WebP or PDF" : "PNG, JPEG or WebP"}, up to 10 MB</small></label>
      <button type="button" className="u-key small d-camera" disabled={disabled} onClick={() => (navigator.mediaDevices?.getUserMedia ? setOpen(true) : native.current.click())}><Fx />Use the camera</button>
      <input ref={native} className="u-hide" type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" onChange={grab} />
      {open && <Camera onShot={f => { setOpen(false); take([f]); }} onClose={() => setOpen(false)} />}</div>
  );
}

export const Offline = ({ api }) => <p className="b-offline">{api.status?.model === "loading" ? "Patram is loading. Your own pages can be checked in a few minutes. The examples work now." : "Checking your own pages needs the server with Patram. These ready-made examples work without it."} <TryIt /></p>;
export function Progress({ desk, kind }) {
  const b = desk.busy;
  if (!b || b.kind !== kind) return null;
  const all = b.job ? (b.job.sheets || [b.job.sheet]).flatMap(s => s.fields) : [], done = all.filter(f => f.state === "done").length;
  return <div className="d-progress" role="status"><span>{b.of === 0 ? "Opening the pages." : <>{b.of > 1 && `Page ${b.at} of ${b.of}. `}{b.job?.state === "queued" ? (b.job.ahead ? `Waiting for ${plural(b.job.ahead, "other request")} to finish.` : "Starting. The first read after a quiet spell can take a few minutes.") : all.length ? `${done} of ${all.length} fields done.` : "Finding the labels on the page."}</>}</span>
    <button className="u-key small" onClick={desk.stop}><Fx />Stop</button></div>;
}
export const Fault = ({ desk, standin }) => desk.fault && <p className="u-note fault" role="alert">{standin ? voice(desk.fault, "standin") : desk.fault}</p>;
