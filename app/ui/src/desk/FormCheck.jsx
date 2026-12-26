/* Check a whole form: first the photo, then every field boxed on the page, with what each reader saw. */
import { useEffect, useRef, useState } from "react";
import { Fx, plural } from "../lib.jsx";
import { Arrow } from "../components/marks.jsx";
import PhotoGuide from "./PhotoGuide.jsx";
import { Fault, FieldProof, Offline, PageMap, Picker, Progress, Tag, tally } from "./parts.jsx";
import { voice } from "./words.js";

const firstHeld = s => (s.fields.find(f => f.outcome === "review") || s.fields.find(f => f.warnings?.length) || s.fields[0])?.key;

export default function FormCheck({ desk, api, standin, onReview }) {
  const [at, setAt] = useState(null), [pick, setPick] = useState(null), [labels, setLabels] = useState("");
  const sheet = desk.sheets.find(s => s.id === at) || desk.sheets[0], sel = sheet && (sheet.fields.some(f => f.key === pick) ? pick : firstHeld(sheet)), field = sheet?.fields.find(f => f.key === sel);
  const [photo, setPhoto] = useState(null), turn = useRef(0);
  const drop = () => { turn.current++; setPhoto(null); }, open = id => { setAt(id); setPick(null); drop(); };
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo?.url]);
  const take = async ([file]) => {
    const mine = ++turn.current, url = URL.createObjectURL(file);
    desk.setFault(""); setPhoto({ file, url });
    try { const result = await desk.checkPhoto(file); if (mine === turn.current) setPhoto({ file, url, result }); } catch (e) { if (mine === turn.current) { setPhoto(null); desk.setFault(e.message); } }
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
          <p className="u-dim">Please don’t upload real identity documents.</p></div> : <Offline api={api} />}
        <Progress desk={desk} kind="form" /><Fault desk={desk} standin={standin} />
      </aside>
      {photo ? <PhotoGuide photo={photo} api={api} busy={!!desk.busy} onDrop={drop} onCheck={() => desk.checkForms([photo.file], labels, open)} /> : sheet ? <>
        <div className="d-stage"><PageMap sheet={sheet} sel={sel} onPick={setPick} />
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
