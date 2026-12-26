import confetti from "canvas-confetti";
import { m, useAnimationControls } from "framer-motion";
import { memo, useEffect, useRef, useState } from "react";
import { isExactCopy } from "../data/exact.js";
import { proofSlip } from "../data/slip.js";
import { Fx, VERDICT, plural } from "../lib.jsx";
import { JUDGED } from "./GlyphLens.jsx";
import { Lock, Slip } from "./marks.jsx";

/* Only for an accepted copy in which every codepoint is the printed one. */
export const celebrate = () => {
  const theme = getComputedStyle(document.documentElement);       // the confetti is drawn on a canvas, which can't read theme variables itself
  confetti({ particleCount: 90, spread: 70, startVelocity: 36, origin: { y: .82 }, colors: ["--accent-exact", "--paper-edge", "--accent-confusable"].map(v => theme.getPropertyValue(v).trim()), disableForReducedMotion: true });
};

/* Accept stays focusable while locked, so a person who tries it feels the refusal and hears why. */
export default memo(function VerdictDock({ d, state, mine, onVerdict, refused, provenance, source, copy }) {
  const [copied, setCopied] = useState("");
  useEffect(() => setCopied(""), [d, mine]);
  const copySlip = async () => {       // a page served without https has no clipboard at all, so the whole call is guarded
    try { await navigator.clipboard.writeText(proofSlip({ provenance, source, copy, d, verdict: mine && VERDICT[mine] })); setCopied("Slip copied"); }
    catch { setCopied("The browser didn’t allow copying"); }
  };
  const shake = useAnimationControls(), locked = !isExactCopy(d), busy = state && state !== "done", empty = !d.cols.length && !state, before = useRef(refused);
  useEffect(() => {
    if (refused === before.current) return;
    before.current = refused;
    shake.start({ x: [0, -11, 10, -7, 5, -2, 0], transition: { duration: .42, ease: "easeOut" } });
  }, [refused, shake]);
  const off = k => busy || empty || (k === "accept" && locked);
  const why = state === "failed" ? "The read failed, so there is no copy to judge." : busy ? "Waiting for the copy." : empty ? "Nothing to judge yet." : !d.cols.length ? "Accept is locked: there are no characters to compare."
    : d.mismatch && d.confusable ? `Accept is locked: ${plural(d.mismatch, "codepoint")} ${d.mismatch === 1 ? "doesn’t" : "don’t"} match, and ${d.confusable} ${d.confusable === 1 ? "more only looks" : "more only look"} the same.`
    : d.mismatch ? `Accept is locked: ${plural(d.mismatch, "codepoint")} ${d.mismatch === 1 ? "doesn’t" : "don’t"} match.`
    : d.confusable ? `Accept is locked: ${plural(d.confusable, "codepoint")} only ${d.confusable === 1 ? "looks" : "look"} the same.` : "Every codepoint matches.";
  return (
    <section className="b-verdict" aria-label="Verdict">
      <h3>Yathavat verdict</h3>
      <p className="u-why" id="u-why" role="status">{mine && <b className={mine}>{VERDICT[mine]} recorded. </b>}{why}</p>
      <div className="u-gate">{Object.keys(VERDICT).map((k, i) => { const Icon = k === "accept" && locked ? Lock : JUDGED[k]; return (
        <m.button key={k} className={"u-key " + k} aria-pressed={mine === k} aria-disabled={off(k)} aria-describedby="u-why" aria-keyshortcuts={String(i + 1)} animate={k === "accept" ? shake : undefined} onClick={() => onVerdict(k)}>
          <Fx /><kbd>[{i + 1}]</kbd><Icon size={16} aria-hidden="true" /><span>{VERDICT[k]}</span></m.button>); })}</div>
      <div className="b-slipRow"><button className="u-key small" disabled={busy || empty} onClick={copySlip}><Fx /><Slip size={14} />Copy proof slip</button><span role="status">{copied}</span></div>
    </section>
  );
});
