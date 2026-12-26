/* Many pages at once: every page as a small sheet, and only the ones that need a person stand out. */
import { useEffect, useRef, useState } from "react";
import { Fx, plural } from "../lib.jsx";
import { Alike, Arrow, Exact, Pending, Slip } from "../components/marks.jsx";
import { Fault, FieldProof, Offline, PageMap, Picker, Progress, tally } from "./parts.jsx";
import { MAX_STACK } from "./useDesk.js";

const LOOK = { pass: ["Passed", "accept", Exact], person: ["Needs a person", "review", Alike], empty: ["No label found", "abstain", Slip], failed: ["Not checked", "abstain", Pending], wait: ["Waiting", "", Pending] };
export const standing = s => s.state === "failed" ? "failed" : s.state && s.state !== "done" ? "wait" : !s.fields.length ? "empty" : s.fields.some(f => ["review", "job_error"].includes(f.outcome)) ? "person" : "pass";
const same = (a, b) => (a ?? "").normalize("NFC") === (b ?? "").normalize("NFC");

export default function Stack({ desk, api, standin, onReview }) {
  const [at, setAt] = useState(null), [pick, setPick] = useState(null), [field, setField] = useState(null), [only, setOnly] = useState(false), [filter, setFilter] = useState(false), close = useRef(null);
  const stack = desk.stacks.find(s => s.id === at) || desk.stacks[0], sheets = stack?.sheets || [], n = k => sheets.filter(s => standing(s) === k).length, open = sheets.find(s => s.id === pick);
  const shown = filter ? sheets.filter(s => standing(s) !== "pass") : sheets, caught = stack && !stack.mine ? sheets.filter(s => s.fields.some(f => f.outcome === "review" && !same(f.answer, s.printed))).length : 0;
  const now = open?.fields.find(f => f.key === field) || open?.fields.find(f => f.outcome === "review") || open?.fields[0];
  const go = id => { setPick(id); setField(null); }, showStack = id => { setAt(id); setPick(null); setFilter(false); };
  useEffect(() => { if (pick) close.current?.scrollIntoView({ block: "nearest" }); }, [pick]);
  return (
    <div className="d-stack">
      <aside className="d-rail" aria-label="Stacks"><h3>{plural(desk.stacks.length, "stack")}</h3>
        <ul className="d-sheets">{desk.stacks.map(s => <li key={s.id}><button aria-pressed={s.id === stack.id} onClick={() => showStack(s.id)}><Fx /><b>{s.name}</b><small>{s.mine ? (standin ? "Stand-in answers, fake" : "Live Patram 1.5") : "Recorded, real Patram 1.5"}</small></button></li>)}</ul>
        <div className="d-own"><h3>Check your own</h3>
          {api.ready ? <><Picker many={MAX_STACK} pdf disabled={!!desk.busy} label={`Drop up to ${MAX_STACK} pages or a PDF`} onFault={desk.setFault} onFiles={f => desk.checkStack(f, only, showStack)} />
            <label className="d-tick"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /><span>Read only the student name. It is much faster.</span></label><p className="u-dim">Please don’t upload real identity documents.</p></> : <Offline api={api} />}
          <Progress desk={desk} kind="stack" /><Fault desk={desk} standin={standin} /></div></aside>
      {stack ? <section className="d-pile" aria-label={stack.name}>
        <header><p className="d-sum" role="status"><b className="exact">{n("pass")}</b> of {sheets.length} pages passed. <b className="confusable">{n("person")}</b> {n("person") === 1 ? "needs" : "need"} a person.{n("wait") ? ` ${n("wait")} still to go.` : ""}{n("empty") + n("failed") ? ` ${n("empty") + n("failed")} couldn’t be checked.` : ""}</p>
          <button className="u-key small" aria-pressed={filter} onClick={() => setFilter(x => !x)}><Fx />{filter ? "Show every page" : "Show only the ones to look at"}</button></header>
        {caught > 0 && <p className="u-dim">These are the first 24 pages of our pilot run, with the student name Patram really returned. It got {caught} names wrong and gave no warning. All {caught} were held for a person.</p>}
        {open && <div className="d-open" ref={close}><div className="d-openHead"><h2>{open.name}</h2><button className="u-key small" onClick={() => setPick(null)}><Fx />Close this page</button></div>
          <PageMap sheet={open} sel={now?.key} onPick={setField} />
          <div className="d-side">{open.fields.length > 1 && <p className="u-lab">{tally(open)}. Press a box to see it.</p>}{now ? <FieldProof field={now}>{now.outcome === "review" && now.record && <button className="u-key small" onClick={() => onReview(open.id + "/" + now.key)}><Fx />Open in the review desk<Arrow size={14} /></button>}</FieldProof>
            : <p className="u-dim">{open.why || (open.state === "done" ? "No label that Yathavat knows was found on this page." : "Waiting for its turn.")}</p>}</div></div>}
        <ul className="d-grid">{shown.map(s => { const [word, tone, Icon] = LOOK[standing(s)]; return <li key={s.id}><button className={tone} aria-pressed={s.id === pick} onClick={() => go(s.id === pick ? null : s.id)}><Fx /><img src={s.image} alt="" loading="lazy" /><b>{s.name}</b><span className={"u-tag d-tag " + tone}><Icon size={12} />{word}</span></button></li>; })}</ul>
        {!shown.length && <p className="u-dim">Every page passed.</p>}
      </section> : <p className="u-dim">No pages here yet.</p>}
    </div>
  );
}
