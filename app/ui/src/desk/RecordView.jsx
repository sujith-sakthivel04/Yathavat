/* The record: every decision in order, a check that nobody changed it, and the spreadsheet. */
import { useMemo, useState } from "react";
import { Fx, pad, plural } from "../lib.jsx";
import { Differs, Exact, Slip } from "../components/marks.jsx";
import { csv, rows, xlsx } from "./export.js";
import { head, tampered, toText, verify } from "./record.js";
import { FROM, TAG } from "./words.js";

const NAMES = { student_name: "Student name", dob: "Date of birth", reg_no: "Registration number", parent_name: "Parent or guardian name", issue_date: "Date of issue" }, name = f => NAMES[f] || f;
function save(data, file, type) {
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob([data], { type }));
  a.href = u; a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}

export default function RecordView({ desk, api }) {
  const { log } = desk, last = head(log), [result, setResult] = useState(null), [noted, setNoted] = useState("");
  const table = useMemo(() => rows(log, name), [log]), empty = !log.length;
  /* The browser checks the chain. The server also checks that it really made the live decisions, which a rebuilt chain can't imitate. */
  const check = async (text, what, note = "", change = null) => {
    const r = verify(text, note);
    setResult({ ...r, what, change });
    if (!r.ok || !api.status) return;
    try { const s = await api.call("desk/verify", { json: { record: text, head: note } }); setResult({ ...r, ok: r.ok && s.ok && !s.unsealed.length, what, change, server: s, why: s.unsealed.length ? `Entry ${s.unsealed[0]} says it is a live decision, but this server didn’t make it.` : s.why }); } catch { /* the browser's own check stands */ }
  };
  const file = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; if (f.size > 2_000_000) return setResult({ ok: false, why: "That file is too big to be a record.", what: f.name }); check(await f.text(), f.name, noted); };
  const spoil = () => { const t = tampered(log); if (t) check(t.text, "A copy with one letter changed", "", t); };
  return (
    <div className="d-record">
      <section className="d-receipt b-paper" aria-label="Record"><Fx /><p className="b-sheetHead"><span>Record of decisions</span><span>{plural(log.length, "entry", "entries")}</span></p>
        <ol className="d-log" tabIndex={0}>{log.toReversed().map(e => <li key={e.number} className={result?.at === e.number ? "bad" : ""}><i>{pad(e.number)}</i>{e.type === "person"
          ? <span><b>{e.who}</b> {e.choice === "asked for a new photo" ? e.choice : `${e.choice} entry ${pad(e.about)}`}<small>{e.choice === "asked for a new photo" ? `About entry ${pad(e.about)}` : name(log[e.about - 1].field)}</small></span>
          : <span><b className="u-val">{e.value || (e.outcome === "abstain" ? "(nothing printed)" : "(held back)")}</b><small>{name(e.field)}, {e.document}. {FROM[e.source]?.short}</small></span>}
          <em className={e.type === "person" ? "" : e.outcome}>{e.type === "person" ? "Person" : TAG[e.outcome]}</em><code title={e.hash}>{e.hash.slice(0, 8)}</code></li>)}</ol>
        <p className="d-head"><span>Fingerprint of the last entry. Note it down to prove later that nothing was cut off.</span><code>{last}</code></p></section>
      <aside className="d-tools">
        <section><h2>Has anyone changed it?</h2>
          <div className="b-actions"><button className="u-key primary" disabled={empty} onClick={() => check(toText(log), "This record")}><Fx />Verify this record</button><button className="u-key ghost" disabled={empty || !log.some(e => e.value)} onClick={spoil}><Fx />Change one letter, then verify</button></div>
          {result && <div className={"d-seal " + (result.ok ? "exact" : "mismatch")} role="status">{result.ok ? <Exact size={26} /> : <Differs size={26} />}<div><b>{result.ok ? "Unchanged" : "Changed"}</b>
            <p>{result.what}: {result.ok ? `${plural(result.count, "entry", "entries")}, each in place.` : result.why}</p>
            {result.change && <p className="u-val">Entry {result.change.number}: “{result.change.from}” became “{result.change.to}”</p>}
            {result.ok && result.server && <p>{result.server.sealed ? `${plural(result.server.sealed, "decision")} made by this server. ` : ""}{result.server.examples ? `${plural(result.server.examples, "entry is an example", "entries are examples")}.` : ""}</p>}</div></div>}
          <label className="b-input"><span className="u-lab">Fingerprint you noted down, if you have one</span><input className="u-val" value={noted} maxLength={64} spellCheck={false} onChange={e => setNoted(e.target.value)} /></label>
          <label className="u-well d-drop"><input type="file" accept=".jsonl,.txt,.json" onChange={file} /><span>Verify a saved record</span><small>Open it in Notepad, change a letter, save it and try it here</small></label></section>
        <section><h2>Take it with you</h2>
          <div className="b-actions"><button className="u-key" disabled={empty} onClick={() => save(toText(log), "yathavat-record.jsonl", "application/x-ndjson")}><Fx /><Slip size={14} />Record</button>
            <button className="u-key" disabled={empty} onClick={() => save(xlsx(table), "yathavat-values.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}><Fx />Excel</button>
            <button className="u-key" disabled={empty} onClick={() => save(csv(table), "yathavat-values.csv", "text/csv;charset=utf-8")}><Fx />CSV</button></div>
          <p className="u-dim">Held values are left blank, with the reason beside them. In the Excel file every value is text, so Excel can’t turn 007 into 7.</p>
          {desk.examples && <button className="u-key small ghost" disabled={!!desk.busy} onClick={() => { desk.clear(); setResult(null); }}><Fx />Clear the examples and start fresh</button>}
          <p className="u-dim">The record stays in this browser. Closing the page deletes it.</p></section>
      </aside>
    </div>
  );
}
