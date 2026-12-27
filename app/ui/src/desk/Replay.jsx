/* Plays one finished check again, step by step, on top of the page it was made on. It only shows what was already decided. */
import { useEffect, useState } from "react";
import { Fx } from "../lib.jsx";
import { Crop } from "./parts.jsx";
import { FROM, TAG } from "./words.js";

const WAIT = [1700, 1500, 1700, 1700, 1900];                       // how long each step stays, except the last
export const canReplay = f => f?.state === "done" && f.box && f.image && f.grid?.length > 1 && ["accept", "review"].includes(f.outcome);

export default function Replay({ sheet, field: f, onClose }) {
  const [step, setStep] = useState(0), who = FROM[f.from].who, [w, h] = sheet.size, last = step === WAIT.length;
  useEffect(() => { if (last) return; const t = setTimeout(() => setStep(s => s + 1), WAIT[step]); return () => clearTimeout(t); }, [step, last]);
  useEffect(() => { const on = e => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); }, [onClose]);
  const [x0, y0, x1, y1] = f.box, p = w / 90, spot = { left: `${(x0 - p) / w * 100}%`, top: `${(y0 - p) / h * 100}%`, width: `${(x1 - x0 + 2 * p) / w * 100}%`, height: `${(y1 - y0 + 2 * p) / h * 100}%` }, low = (y0 + y1) / 2 < h * .5;
  const SAY = [`${who} reads the whole page`, `${who} gives an answer`, "Our code finds the field from its printed label", "A second reader sees only that spot, not the answer", "The two are compared, letter by letter", f.outcome === "accept" ? "They agree and no alarm fired" : f.checks[1]?.ok === false ? "They don’t agree, so a person decides" : "An alarm fired, so a person decides"];
  return (
    <div className={`d-replay at${step}`} role="group" aria-label="Replay of this check">
      {step === 0 && <i className="d-scan" aria-hidden="true" />}
      {step >= 2 && <i className="d-spot" style={spot} aria-hidden="true" />}
      <div className={"d-play " + (low ? "low" : "high")}>
        <p className="d-say" aria-live="polite"><i>{step + 1}</i>{SAY[step]}</p>
        {step >= 1 && step < 4 && <p className="d-line"><small>{who}</small><b>{[...f.answer].map((c, i) => <span key={i} style={step === 1 ? { animationDelay: i * 45 + "ms" } : { animation: "none" }}>{c === " " ? "\u00a0" : c}</span>)}</b></p>}
        {step === 3 && <div className="d-lensed"><Crop field={{ ...f, doubt: null }} /><i aria-hidden="true" /></div>}
        {step >= 4 && <div className="d-match">{f.grid.slice(0, 2).map((r, k) => <p key={k}><small>{k ? "Second reader" : who}</small><b>{r.cells.map((c, i) => <span key={i} className={c.s === "same" || c.s === "none" ? "" : "off"} style={{ animationDelay: i * 60 + "ms" }}>{c.c === " " || !c.c ? "\u00a0" : c.c}</span>)}</b></p>)}</div>}
        {last && <strong className={"d-stamp " + f.outcome}>{TAG[f.outcome]}</strong>}
        <div className="d-again">{last && <button className="u-key small" onClick={() => setStep(0)}><Fx />Again</button>}<button className="u-key small ghost" onClick={onClose}><Fx />{last ? "Close" : "Skip"}</button></div>
      </div>
    </div>
  );
}
