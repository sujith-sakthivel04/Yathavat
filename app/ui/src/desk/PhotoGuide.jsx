/* Is this photo good enough? Shown before Patram is used, so nobody waits for a page that can't be read. */
import { Fx } from "../lib.jsx";
import { Arrow, Exact, Frame, Pending } from "../components/marks.jsx";
import { PageMap } from "./parts.jsx";
import { tip } from "./words.js";

const SAYS = { good: ["This photo is good enough to check.", "exact", Exact], partly: ["Some of this photo is hard to read.", "confusable", Frame], again: ["Take this photo again.", "confusable", Frame] };

export default function PhotoGuide({ photo, api, busy, onCheck, onDrop }) {
  const r = photo.result, [title, tone, Icon] = r ? SAYS[r.verdict] : ["Looking at the photo.", "", Pending], bad = r?.fields.filter(f => f.problems.length) || [];
  const sheet = r ? { name: photo.file.name, image: r.image, size: r.size, fields: r.fields.map(f => ({ ...f, outcome: f.problems.length ? "review" : f.blank ? "abstain" : "accept" })) } : { name: photo.file.name, image: photo.url, size: null, fields: [] };
  return <>
    <div className="d-stage"><PageMap sheet={sheet} onPick={() => {}} says={f => (f.problems?.length ? "hard to read" : f.blank ? "nothing printed" : "clear")} /></div>
    <section className="d-side d-guide" aria-label="Photo check"><div className={"d-seal " + tone} role="status"><Icon size={26} /><div><b>{title}</b>
      {r && <p>{r.verdict === "good" ? `${r.fields.length} labels found, and every value is clear.` : r.tips.map(tip).join(" ")}</p>}</div></div>
      {bad.length > 0 && <p className="u-dim">Hard to read: {bad.map(f => f.name.toLowerCase()).join(", ")}.</p>}
      {r && <><p className="u-dim">Yathavat looked at this photo without using Patram. {r.verdict === "good" ? "Patram hasn’t read it yet." : "A new photo helps more than asking the AI again."}</p>
        <div className="b-actions"><button className={"u-key " + (r.verdict === "again" ? "ghost" : "primary")} disabled={!api.ready || busy} onClick={onCheck}><Fx />{r.verdict === "again" ? "Check it anyway" : "Check every field"}<Arrow /></button>
          <button className={"u-key " + (r.verdict === "again" ? "primary" : "ghost")} onClick={onDrop}><Fx />Choose another</button></div>
        {!api.ready && <p className="u-dim">{api.status?.model === "loading" ? "Patram is still loading. You can check the fields when it is ready." : "Reading the fields needs the server with Patram. This photo check works without it."}</p>}</>}
    </section></>;
}
