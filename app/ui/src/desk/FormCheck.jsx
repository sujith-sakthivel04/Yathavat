/* Check a whole form: first the photo, then every field boxed on the page, with what each reader saw. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Fx, plural } from "../lib.jsx";
import { Arrow } from "../components/marks.jsx";
import Bring from "./Bring.jsx";
import PhotoGuide from "./PhotoGuide.jsx";
import { Fault, FieldProof, PageMap, Picker, Progress, Tag, tally } from "./parts.jsx";
import Replay, { canReplay } from "./Replay.jsx";
import { asData, proofSheet } from "./proofSheet.js";
import { FINAL } from "../data/cases.js";

const firstHeld = s => (s.fields.find(f => f.outcome === "review") || s.fields.find(f => f.warnings?.length) || s.fields[0])?.key;

export default function FormCheck({ desk, api, standin, onReview }) {
  const [at, setAt] = useState(null), [pick, setPick] = useState(null), [labels, setLabels] = useState(""), [play, setPlay] = useState(null);
  const sheet = desk.sheets.find(s => s.id === at) || desk.sheets[0], sel = sheet && (sheet.fields.some(f => f.key === pick) ? pick : firstHeld(sheet)), field = sheet?.fields.find(f => f.key === sel);
  const [photo, setPhoto] = useState(null), turn = useRef(0), stop = useCallback(() => setPlay(null), []), playing = field && play === sheet.id + field.key;
  const drop = () => { turn.current++; setPhoto(null); }, open = id => { setAt(id); setPick(null); drop(); };
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo?.url]);
  const take = async ([file]) => {
    const mine = ++turn.current, url = URL.createObjectURL(file);
    desk.setFault(""); setPhoto({ file, url });
    try { const result = await desk.checkPhoto(file); if (mine === turn.current) setPhoto({ file, url, result }); } catch (e) { if (mine === turn.current) { setPhoto(null); desk.setFault(e.message); } }
  };
  const keep = async () => {
    const made = await Promise.all([["page", sheet.image], ...sheet.fields.map(f => [f.key, f.image])].map(async ([k, src]) => [k, await asData(src)]));
    const entries = Object.fromEntries(sheet.fields.map(f => [f.key, desk.log[desk.entry[sheet.id + "/" + f.key] - 1]]));
    const u = URL.createObjectURL(new Blob([proofSheet(sheet, Object.fromEntries(made), entries, FINAL.code, new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }))], { type: "text/html" })), a = document.createElement("a");
    a.href = u; a.download = `yathavat-proof-sheet-${sheet.name.replace(/[^\w]+/g, "-").slice(0, 40)}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  };
  const totals = desk.sheets.reduce((n, s) => { s.fields.forEach(f => { n[f.outcome === "job_error" ? "review" : f.outcome] = (n[f.outcome === "job_error" ? "review" : f.outcome] || 0) + 1; }); return n; }, {});
  return (
    <div className="d-form">
      <aside className="d-rail" aria-label="Pages">
        <h3>{plural(desk.sheets.length, "page")}</h3>
        <p className="u-lab">{totals.accept || 0} accepted, {totals.review || 0} for a person, {totals.abstain || 0} not printed</p>
        <ul className="d-sheets">{desk.sheets.map(s => <li key={s.id}><button aria-pressed={!photo && s.id === sheet.id} onClick={() => open(s.id)}><Fx /><b>{s.name}</b><small>{tally(s)}</small></button></li>)}</ul>
        {api.status ? <div className="d-own"><h3>Check your own</h3>
          <Picker disabled={!!desk.busy} label="Choose a photo of a page" onFault={desk.setFault} onFiles={take} />
          <label className="b-input"><span className="u-lab">Extra labels to read, exactly as printed, with commas between</span><input className="u-val" value={labels} maxLength={180} placeholder="PAN No, Address" onChange={e => setLabels(e.target.value)} /></label>
          <p className="u-dim">Please don’t upload real identity documents.</p></div> : <Bring desk={desk} onOpen={open} />}
        <Progress desk={desk} kind="form" /><Fault desk={desk} standin={standin} />
      </aside>
      {photo ? <PhotoGuide photo={photo} api={api} busy={!!desk.busy} onDrop={drop} onCheck={() => desk.checkForms([photo.file], labels, open)} /> : sheet ? <>
        <div className="d-stage"><PageMap sheet={sheet} sel={sel} onPick={setPick}>{playing && <Replay key={play} sheet={sheet} field={field} onClose={stop} />}</PageMap>
          {canReplay(field) && <button className="u-key d-watch" disabled={playing} onClick={() => setPlay(sheet.id + field.key)}><Fx /><i aria-hidden="true" />Watch this check: {field.name.toLowerCase()}</button>}
          {sheet.fields.length > 0 && sheet.fields.every(f => f.outcome) && <button className="u-key small ghost d-keep" onClick={keep}><Fx />Save a proof sheet to print</button>}
          {sheet.photo?.length > 0 && <p className="u-note confusable">This picture is poor: {sheet.photo.join(". ")}. A new photo will help more than another try.</p>}
          {sheet.warnings?.map(w => <p key={w} className="u-note confusable">Worth a look: {w}.</p>)}</div>
        <div className="d-side">
          <ul className="d-fields" aria-label="Fields">{sheet.fields.map((f, i) => <li key={f.key}><button aria-pressed={f.key === sel} onClick={() => setPick(f.key)}><Fx /><i>{i + 1}</i><span><small>{f.name}</small><b className="u-val">{f.outcome === "accept" ? f.value : f.outcome === "abstain" ? "(nothing)" : f.outcome ? "(held back)" : "…"}</b></span><Tag outcome={f.outcome} /></button></li>)}</ul>
          {field ? <FieldProof field={field}>{field.outcome === "review" && field.record && <button className="u-key small" onClick={() => onReview(sheet.id + "/" + field.key)}><Fx />Open in the review desk<Arrow size={14} /></button>}</FieldProof>
            : sheet.state === "done" && <p className="u-dim">No label that Yathavat knows was found on this page. Type the printed label on the left and try again.</p>}
        </div></> : <p className="u-dim">No pages here yet.</p>}
    </div>
  );
}
