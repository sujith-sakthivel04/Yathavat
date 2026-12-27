/* Two documents side by side. It says where they differ, never which one is right. */
import { useState } from "react";
import { Fx } from "../lib.jsx";
import { Alike, Arrow, Differs, Exact } from "../components/marks.jsx";
import { Fault, From, Offline, PageMap, Picker, Progress } from "./parts.jsx";
import { FROM } from "./words.js";

const SAYS = { same: ["Same", "exact", Exact], different: ["Different", "mismatch", Differs], person: ["Needs a person", "confusable", Alike] };
const cap = t => t[0].toUpperCase() + t.slice(1);
/* marks count characters the way Python does, so the text is cut by codepoint. */
function Marked({ value, spans }) {
  if (value === null) return <span className="u-dim">(held back)</span>;
  const all = [...value], out = [];
  let last = 0;
  spans.forEach(([i, j], k) => { out.push(all.slice(last, i).join(""), <mark key={k} className={i === j ? "gap" : ""}>{all.slice(i, j).join("") || "\u00a0"}</mark>); last = j; });
  return <>{out}{all.slice(last).join("")}</>;
}

export default function CompareDocs({ desk, api, standin, onReview }) {
  const [at, setAt] = useState(null), [pick, setPick] = useState(null), [files, setFiles] = useState([null, null]);
  const c = desk.compares.find(x => x.id === at) || desk.compares[0], sel = pick || c?.rows?.find(r => r.result === "different")?.key || c?.sheets[0].fields[0]?.key;
  const differ = c?.rows?.filter(r => r.result === "different").length, asks = c?.rows?.filter(r => r.result === "person").length;
  const order = c?.sheets[0].fields.map(f => f.key), pair = c?.sheets.map(s => ({ ...s, fields: s.fields.toSorted((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) }));       // the same number means the same field on both
  return (
    <div className="d-compare">
      {c ? <>
        {desk.compares.length > 1 && <div className="d-chips" role="group" aria-label="Comparisons">{desk.compares.map(x => <button key={x.id} className="u-key small" aria-pressed={x.id === c.id} onClick={() => { setAt(x.id); setPick(null); }}><Fx />{x.mine ? x.sheets.map(s => s.name).join(" and ") : "Example pair"}</button>)}</div>}
        <div className="d-pair">{pair.map(s => <figure key={s.id}><figcaption><b>{s.name}</b>{s.fields[0] && <From from={s.fields[0].from} />}</figcaption><PageMap sheet={s} sel={sel} onPick={setPick} /></figure>)}</div>
        <section className="d-rows" aria-label="Fields compared">
          <h2 aria-live="polite">{c.rows ? `${differ ? `${differ} of ${c.rows.length} fields differ` : "No accepted values differ"}${asks ? `, and ${asks} ${asks === 1 ? "needs" : "need"} a person` : ""}.` : "Reading both documents."}</h2>
          {c.rows?.map(r => { const [word, tone, Icon] = SAYS[r.result], held = c.sheets.map(s => [s, s.fields.find(f => f.key === r.key)]).find(([, f]) => f?.outcome === "review"); return (
            <article key={r.key} className={"d-row " + tone + (r.key === sel ? " on" : "")}>
              <button className="d-rowHead" aria-pressed={r.key === sel} onClick={() => setPick(r.key)}><Fx /><span>{r.name}</span><span className={"u-tag d-tag " + tone}><Icon size={12} />{word}</span></button>
              <div className="b-paper d-twin"><p className="u-val"><Marked value={r.first} spans={r.marks.map(m => [m[0], m[1]])} /></p><p className="u-val"><Marked value={r.second} spans={r.marks.map(m => [m[2], m[3]])} /></p></div>
              <p className="u-lab">{cap(r.why)}.{held && <button className="d-link" onClick={() => onReview(held[0].id + "/" + r.key)}>Open in the review desk</button>}</p></article>); })}
          {c.alone?.length > 0 && <p className="u-dim">Printed on only one of them, so not compared: {c.alone.join(", ").toLowerCase()}.</p>}
          {!c.mine && <p className="u-dim">{FROM.example.long}s. The readers, the decisions and the comparison are real.</p>}
        </section></> : <p className="u-dim">No comparison here yet.</p>}
      <section className="d-own wide" aria-label="Compare your own"><h3>Compare your own two</h3>
        {api.ready ? <><div className="d-two">{["First document", "Second document"].map((n, i) => <Picker key={n} disabled={!!desk.busy} label={n} chosen={files[i]?.name} onFault={desk.setFault} onFiles={([f]) => setFiles(x => x.map((y, k) => (k === i ? f : y)))} />)}
          <button className="u-key primary" disabled={!!desk.busy || !files[0] || !files[1]} onClick={() => desk.compareDocs(...files, id => { setAt(id); setPick(null); })}><Fx />Compare them<Arrow /></button></div></> : <Offline api={api} />}
        <Progress desk={desk} kind="compare" /><Fault desk={desk} standin={standin} /></section>
    </div>
  );
}
