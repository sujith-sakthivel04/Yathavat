/* A short guided walk through the strongest parts. Each stop opens the real feature. Nothing on the way is a mock-up. */
import { useEffect, useRef, useState } from "react";
import { Fx } from "../lib.jsx";

const press = (el, words) => [...el.querySelectorAll("button")].find(b => b.textContent.includes(words) && !b.disabled)?.click();
export const STOPS = [
  { to: "diffs", at: ".b-slips", title: "The problem", say: "Patram changed these names and gave no warning. On an official form, that is a different person." },
  { to: "form", at: ".d-stage", title: "The check", say: "Patram reads the page. A second reader looks only at the printed spot. If they differ, a person decides.", act: el => press(el, "Watch this check") },
  { to: "switches", at: "#switches", title: "Why two readers", say: "Every dot is a scored test. Turn the second reader off and red dots appear: wrong values nobody would have noticed." },
  { to: "benchmarks", at: "#scores", title: "The scores", say: "The rule was frozen before the final pages were read, and they were scored once. Zero isn’t proof of zero, so the limits are here too." },
  { to: "typos", at: "#typos", title: "Every possible typo", say: "We planted every one-character mistake in 119 answers. Point at any square to see what happens to it." },
  { to: "record", at: ".d-tools", title: "The record", say: "Every decision is written down in order. Change one letter in a copy and the check turns red.", act: el => press(el, "Change one letter") },
  { to: "own", at: ".o-own", title: "Your turn", say: "Bring your own page and paste what any AI said is on it, or start with our sample. Nothing leaves your device.", end: true },
];

export default function Tour({ go, onClose }) {
  const [at, setAt] = useState(0), stop = STOPS[at], bar = useRef(null);
  useEffect(() => {
    go(stop.to);
    let el, tries = 0, act;
    const find = () => {                                     // the tab may still be opening
      el = document.querySelector(`main>div:not([hidden]) ${stop.at}`);
      if (!el?.offsetParent) return ++tries < 40 ? (act = setTimeout(find, 50)) : undefined;
      el.classList.add("j-lit");
      const top = el.getBoundingClientRect().top + window.scrollY - (document.querySelector(".b-head")?.offsetHeight || 0) - 14;
      window.scrollTo({ top, behavior: "instant" });
      if (stop.act) act = setTimeout(() => stop.act(el), 700);
    };
    act = setTimeout(find, 60);
    bar.current?.focus({ preventScroll: true });
    return () => { clearTimeout(act); el?.classList.remove("j-lit"); };
  }, [at]);
  useEffect(() => { const on = e => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose(); }; window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); }, [onClose]);
  return (
    <aside className="j-bar" ref={bar} tabIndex={-1} aria-label="Guided tour">
      <div className="j-dots" aria-hidden="true">{STOPS.map((s, i) => <i key={s.title} className={i <= at ? "on" : ""} />)}</div>
      <div className="j-words" aria-live="polite"><p><b>{stop.title}</b><small>{at + 1} of {STOPS.length}</small></p><p>{stop.say}</p></div>
      <div className="j-keys"><button className={"u-key small " + (stop.end ? "primary" : "ghost")} onClick={onClose}><Fx />{stop.end ? "Finish" : "End tour"}</button><button className="u-key small" disabled={!at} onClick={() => setAt(at - 1)}><Fx />Back</button>
        {!stop.end && <button className="u-key small primary" onClick={() => setAt(at + 1)}><Fx />Next</button>}</div>
    </aside>
  );
}
