/* Every scored page as a dot. Turning a check off shows what would have been let through. The decisions are the saved ones: nothing is run again. */
import { memo, useState } from "react";
import DATA from "../data/checks.json";
import { FINAL } from "../data/cases.js";
import { Fx } from "../lib.jsx";

const RULES = ["P", "O", "PO", "POA"], KEYS = ["final", "photos", "tricks", "chaos"];
const CHECKS = [["P", "Patram reads the page", "Told to copy exactly"], ["O", "A second reader looks at the spot", "OCR, found from the printed label"], ["A", "Alarms", "Look-alike letters, capitals, poor photos"]];
const SAYS = ["Patram alone. Every answer goes straight through.", "The OCR reader alone. Every reading goes straight through.", "Both must agree, or a person checks.", "This is Yathavat: both must agree and no alarm may fire, or a person checks."];
const STATE = { w: ["wrong", "Wrong, and accepted"], r: ["right", "Right, and accepted"], h: ["held", "Not accepted"], n: ["none", "Nothing printed, nothing accepted"] };

export default memo(function Switches() {
  const [on, setOn] = useState({ P: true, O: true, A: true }), [spot, setSpot] = useState(null);
  const both = on.P && on.O, rule = RULES.indexOf((on.P ? "P" : "") + (on.O ? "O" : "") + (both && on.A ? "A" : ""));
  const sum = k => { const n = { w: 0, r: 0, h: 0, n: 0 }; DATA[k].forEach(x => n[x[0][rule]]++); return n; };
  const point = k => e => { const i = e.target.dataset.i; if (i !== undefined) setSpot([k, Number(i)]); };
  const move = k => e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const at = spot?.[0] === k ? spot[1] + d : 0; setSpot([k, Math.max(0, Math.min(DATA[k].length - 1, at))]); };
  const hit = spot && DATA[spot[0]][spot[1]];
  return (
    <section className="u-plate" id="switches" aria-label="Switch the checks off"><header><h2>Switch the checks off</h2><span className="u-lab">Recorded, real Patram 1.5</span></header>
      <p className="u-dim">Each dot is one page or word from our scored tests. Turn a check off and see which wrong values would have been accepted.</p>
      <div className="c-row" role="group" aria-label="Checks">{CHECKS.map(([k, name, about]) => { const off = k === "A" && !both; return <button key={k} className="c-switch" role="switch" aria-checked={on[k] && !off} disabled={off} onClick={() => setOn(x => ({ ...x, [k]: !x[k] }))}><Fx /><i aria-hidden="true" /><span><b>{name}</b><small>{off ? "Needs both readers" : about}</small></span></button>; })}</div>
      <p className="c-sum" role="status">{SAYS[rule] || "Nobody is reading. Turn a reader on."}</p>
      <div className="c-sets">{KEYS.map((k, s) => { const n = rule < 0 ? null : sum(k); return (
        <div key={k}><p><b>{FINAL.sets[s].name}</b><span>{n ? <><em className={n.w ? "mismatch" : "exact"}>{n.w}</em> wrong, {n.r} right, {n.h} not accepted</> : "no answers"}</span></p>
          <div className="c-dots" role="application" tabIndex={0} aria-label={`${FINAL.sets[s].name}. Use the left and right arrow keys.`} onPointerOver={point(k)} onPointerDown={point(k)} onKeyDown={move(k)}>{DATA[k].map((x, i) => <i key={i} data-i={i} className={(rule < 0 ? "none" : STATE[x[0][rule]][0]) + (spot?.[0] === k && spot[1] === i ? " on" : "")} />)}</div></div>); })}</div>
      <p className="c-says" role="status">{!hit || rule < 0 ? "Point at a dot, or tap it, to see that page." : <><b>{STATE[hit[0][rule]][1]}.</b> {hit.length > 1 ? <>Printed <span className="u-val">{hit[1] || "(nothing)"}</span>, Patram <span className="u-val">{hit[2] || "(nothing)"}</span>, OCR <span className="u-val">{hit[3] || "(nothing)"}</span></> : "A word from CHAOS-Bench. Its licence keeps the words off this website."}</>}</p>
      <p className="t-keys u-lab"><span><i className="through" />Wrong, accepted</span><span><i className="held" />Right, accepted</span><span><i className="alarm" />Not accepted</span><span><i className="same" />Nothing printed</span></p>
      <p className="u-dim">The rule was frozen before these tests. This view only shows the saved decisions and wasn’t used to choose it. The photos are of 30 of the final pages, so don’t add those two together. On the final pages the OCR reader alone also made no mistakes. The alarms caught nothing extra here and held a few right values.</p>
    </section>
  );
});
