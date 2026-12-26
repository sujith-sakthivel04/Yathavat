import { m, useReducedMotion } from "framer-motion";
import { memo, useMemo } from "react";
import { CATCHES, diff } from "../data/cases.js";
import { Fx, Runs, VERDICT, hex, pad } from "../lib.jsx";
import { reveal } from "./reveal.js";
import { Arrow, Crop } from "./marks.jsx";

const range = (cols, k, at) => { const on = cols.filter(c => c[k]).map(c => c[at]); return on.length ? `${pad(on[0])}–${pad(on.at(-1))}` : `before ${pad(cols[0][at])}`; };

export default memo(function Catches({ onInspect, view, marks }) {
  const still = useReducedMotion();
  const list = useMemo(() => CATCHES.map(c => ({ ...c, d: diff(c.source, c.copy) })), []);
  return (
    <>
      <div className="u-three b-slips">{list.map((c, i) => { const off = c.d.cols.filter(x => x.s !== "exact"); return (
        <m.article className="b-slip" key={c.id} {...reveal(still, i)}><header><h2>{c.why}</h2><span className="u-from"><Crop size={11} />Recorded · {c.id}</span></header>
          <div className="b-paper b-slipPaper"><Fx /><span className="u-lab">Source</span><p className={"u-val " + view} lang="en"><Runs d={c.d} side="a" onPick={() => onInspect(c)} view={view} marks={marks} /></p><span className="u-lab">AI copy</span><p className={"u-val " + view}><Runs d={c.d} side="b" onPick={() => onInspect(c)} view={view} marks={marks} /></p></div>
          <dl className="u-spec"><dt>Source range</dt><dd>{range(off, "a", "at")}</dd><dt>Copy range</dt><dd>{range(off, "b", "bt")}</dd><dt>Codepoints</dt><dd>{off.map(x => `${x.a ? hex(x.a) : "none"} to ${x.b ? hex(x.b) : "none"}`).join(", ")}</dd><dt>Yathavat</dt><dd className={c.outcome}>{VERDICT[c.outcome]}</dd></dl>
          <button className="u-key send" onClick={() => onInspect(c)}><Fx />Inspect in bench<Arrow /></button></m.article>); })}</div>
    </>
  );
});
