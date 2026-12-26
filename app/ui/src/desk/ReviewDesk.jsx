/* Held values, one at a time. A person says whether the answer matches the print. There is no box to type a different value. */
import { useEffect, useRef, useState } from "react";
import { Fx, plural } from "../lib.jsx";
import { Differs, Exact, Frame, Lock } from "../components/marks.jsx";
import { Crop, From, PageMap } from "./parts.jsx";
import { FROM, plainReason, voice } from "./words.js";

const SAID = { confirm: ["Confirmed", "exact"], reject: ["Rejected", "mismatch"], photo: ["New photo needed", "confusable"] };

export default function ReviewDesk({ desk, open, at, setAt }) {
  const [who, setWho] = useState("Reviewer"), left = desk.cases.filter(c => !desk.choices[c.id]), now = desk.cases.find(c => c.id === at) || left[0] || desk.cases[0], f = now?.field, mine = now && desk.choices[now.id];
  const choose = k => {
    if (!now || (k === "confirm" && !f.answer)) return;
    const order = desk.cases.map(c => c.id), i = order.indexOf(now.id), rest = [...order.slice(i + 1), ...order.slice(0, i)].filter(id => !desk.choices[id]);
    desk.choose(now.id, k, who); if (!mine) setAt(rest[0] || now.id);
  };
  const act = useRef(null); act.current = choose;
  useEffect(() => {
    if (!open) return;
    const on = e => { const k = { 1: "confirm", 2: "reject", 3: "photo" }[e.key]; if (k && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.("input,textarea,select,dialog")) { e.preventDefault(); act.current(k); } };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, [open]);
  if (!now) return <p className="u-dim">Nothing is held back. Values that Yathavat won’t accept by itself appear here.</p>;
  const say = t => voice(plainReason(t), f.from);
  return (
    <div className="d-review">
      <aside className="d-rail" aria-label="Held values"><h3>{left.length ? `${left.length} left to check` : "All checked"}</h3>
        <ul className="d-sheets d-queue">{desk.cases.map(c => { const d = desk.choices[c.id]; return <li key={c.id}><button aria-pressed={c.id === now.id} onClick={() => setAt(c.id)}><Fx /><b>{c.field.name}</b><small>{c.sheet.name}</small>{d && <span className={"d-said " + SAID[d.choice][1]}>{SAID[d.choice][0]}</span>}</button></li>; })}</ul></aside>
      <section className="d-judge" aria-label="The held value">
        <header><h2>{f.name}</h2><span className="u-lab">{now.sheet.name}</span><From from={f.from} /></header>
        <div className="d-face"><div><span className="u-lab">Printed on the page</span>{f.image ? <Crop field={f} /> : <div className="d-whole"><PageMap sheet={{ ...now.sheet, fields: [f] }} sel={f.key} onPick={() => {}} /></div>}</div>
          <div><span className="u-lab">What {FROM[f.from].who === "The AI" ? "the AI" : voice(FROM[f.from].who, f.from).replace(/^The/, "the")} returned</span><p className="u-val d-answer">{f.answer || "(nothing)"}</p></div></div>
        <div className="u-note confusable"><b>Why it was held</b><p>{(f.reasons.length ? f.reasons : ["No reason was given"]).map(say).join(". ")}.</p>{f.doubt_text && <p className="u-lab">{voice(f.doubt_text, f.from)}</p>}</div>
        <p className="u-dim">Compare the two, letter by letter. Does the answer match the print exactly?</p>
        <div className="u-gate d-gate">
          <button className="u-key accept" aria-pressed={mine?.choice === "confirm"} disabled={!f.answer} onClick={() => choose("confirm")}><Fx /><kbd>[1]</kbd><Exact />Confirm, it matches</button>
          <button className="u-key mismatch" aria-pressed={mine?.choice === "reject"} onClick={() => choose("reject")}><Fx /><kbd>[2]</kbd><Differs />Reject, it doesn’t</button>
          <button className="u-key review" aria-pressed={mine?.choice === "photo"} onClick={() => choose("photo")}><Fx /><kbd>[3]</kbd><Frame />Ask for a new photo</button></div>
        <p className="d-lock"><Lock size={14} />Nobody can type a corrected value here. A rejected value stays empty in the export.</p>
        <label className="b-input d-who"><span className="u-lab">Your name in the record</span><input className="u-val" value={who} maxLength={40} onChange={e => setWho(e.target.value)} /></label>
        <p className="u-hide" role="status">{plural(left.length, "value")} left to check.</p>
      </section>
    </div>
  );
}
