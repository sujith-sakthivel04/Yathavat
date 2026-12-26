/* Checks one field on a picture of a page. */
import { useEffect, useState } from "react";
import { Fx } from "../lib.jsx";

const TYPES = ["image/png", "image/jpeg", "image/webp"], LIMIT = 10 * 1024 * 1024;

export default function LivePicture({ api, onCheck, standin }) {
  const [file, setFile] = useState(null), [field, setField] = useState("student_name"), [label, setLabel] = useState(""), [fault, setFault] = useState(""), [url, setUrl] = useState("");
  useEffect(() => { if (!file) return; const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const take = f => { if (!f) return; if (!TYPES.includes(f.type)) return setFault("Use a PNG, JPEG or WebP picture of one page."); if (f.size > LIMIT) return setFault("That file is over 10 MB. Try a smaller photo."); setFault(""); setFile(f); };
  const sample = async () => { try { const b = await (await fetch(api.image("recorded/P27B/page"))).blob(); setField("student_name"); take(new File([b], "Sample form.png", { type: "image/png" })); } catch { setFault("The sample form couldn’t be loaded. Try again."); } };
  const go = e => { e.preventDefault(); const body = new FormData(); body.append("file", file); body.append("field", field); body.append("label", label); onCheck(() => api.call("check", { method: "POST", body })); };
  return <section className="u-plate" aria-label="Check a picture"><header><h2>{standin ? "Stand-in test (not Patram)" : "Live Patram"}: check a picture of a page</h2></header>
    <form className="u-pick" onSubmit={go}><label className="u-well u-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]); }}><input type="file" accept={TYPES.join()} onChange={e => take(e.target.files[0])} />{file && url && <img src={url} alt="The page you chose" />}<span>{file ? file.name : "Choose a page image, or drop one here"}</span><small className="u-dim">PNG, JPEG or WebP, up to 10 MB</small></label>
      <div><label><span className="u-lab">Field to read</span><select className="u-well" value={field} onChange={e => setField(e.target.value)}><option value="student_name">Student name</option><option value="dob">Date of birth</option><option value="reg_no">Registration number</option><option value="custom">Another field</option></select></label>
        {field === "custom" && <label><span className="u-lab">Label, exactly as printed</span><input className="u-well u-val" value={label} maxLength={60} required onChange={e => setLabel(e.target.value)} /></label>}
        <div className="u-gate two"><button className="u-key send" disabled={!file}><Fx />Check this field</button><button className="u-key" type="button" onClick={sample}><Fx />Use a sample form</button></div>
        {fault && <p className="u-note fault" role="alert">{fault}</p>}<p className="u-dim">Pages stay in memory for this session only. Please don’t upload real identity documents.</p></div></form></section>;
}
