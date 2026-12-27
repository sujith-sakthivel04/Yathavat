/* Eight real Patram answers beside the print. The visitor has five seconds for each, then sees what they, Patram and Yathavat let through. */
import { memo, useCallback, useEffect, useRef, useState } from "react";
import READY from "../data/desk.json";
import { PILOT, diff } from "../data/cases.js";
import { Fx } from "../lib.jsx";
import { Arrow, Differs, Exact } from "./marks.jsx";

const SECONDS = 5, PICK = ["P09B", "P12B", "P08B", "P11A", "P10B", "P27B", "P04B", "P03A"];          // four that Patram got wrong and four it got right
const ALL = [...READY.sheets, ...READY.stacks.flatMap(s => s.sheets)];
const PRINTED = { P27B: "Rakhit Sharma" };                                                             // the single form doesn't carry its printed name
const ROUNDS = PICK.map(id => { const s = ALL.find(x => x.id === id), f = s.fields.find(x => x.key === "student_name"), printed = s.printed || PRINTED[id]; return { id, image: f.image, answer: f.answer, printed, wrong: printed !== f.answer, outcome: f.outcome }; });
const WRONG = ROUNDS.filter(r => r.wrong), RIGHT = ROUNDS.filter(r => !r.wrong);
const shuffled = list => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const Side = ({ r, side }) => diff(r.printed, r.answer).cols.map((c, i) => (c[side] ? <span key={i} className={c.s === "exact" ? "" : "off"}>{c[side]}</span> : <i key={i} aria-hidden="true" />));

export default memo(function SpotIt({ onDesk, open }) {
  const [rounds, setRounds] = useState(ROUNDS), [at, setAt] = useState(-1), [said, setSaid] = useState([]), [timed, setTimed] = useState(true), box = useRef(null);
  const playing = at >= 0 && at < rounds.length, done = at === rounds.length, r = rounds[at];
  const start = again => { setRounds(again ? shuffled(ROUNDS) : ROUNDS); setSaid([]); setAt(0); };
  const born = useRef(0), [away, setAway] = useState(false), running = playing && open && !away;
  /* A second tap meant for the last name must not answer the next one. */
  const answer = useCallback(what => { if (what !== "late" && performance.now() - born.current < 250) return; setSaid(s => [...s, what]); setAt(n => n + 1); }, []);
  useEffect(() => { born.current = performance.now(); }, [at]);
  /* Leaving the page or the tab stops the clock. Coming back gives this name its full time again. */
  useEffect(() => { const on = () => setAway(document.hidden); document.addEventListener("visibilitychange", on); return () => document.removeEventListener("visibilitychange", on); }, []);
  useEffect(() => { if (!running || !timed) return; const t = setTimeout(() => answer("late"), SECONDS * 1000); return () => clearTimeout(t); }, [running, timed, at, answer]);
  useEffect(() => {                                                   // the card grows when it starts and when it ends, so bring all of it back on screen
    if (at !== 0 && !done) return;
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: box.current.offsetHeight > window.innerHeight - 120 ? "start" : "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  }, [at === 0, done]);
  const keys = e => { if (!playing || e.repeat) return; const k = { ArrowLeft: "same", ArrowRight: "different" }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); answer(k); } };
  const caught = rounds.filter((x, i) => x.wrong && said[i] === "different").length, missed = done ? rounds.filter((x, i) => x.wrong && said[i] !== "different") : [], fair = rounds.filter((x, i) => !x.wrong && said[i] === "same").length;
  const held = WRONG.filter(x => x.outcome !== "accept").length, passed = RIGHT.filter(x => x.outcome === "accept").length;
  return (
    <section className="s-spot" id="spot" aria-label="Can you spot it?" ref={box} tabIndex={-1} onKeyDown={keys}>
      {at < 0 && <div className="s-intro"><div><h2>Can you spot it?</h2><p>Eight names, each with the answer real Patram 1.5 gave. Some answers are wrong by one letter. You have {SECONDS} seconds for each, like a clerk with a pile of forms.</p></div>
        <div className="s-go"><button className="u-key primary" onClick={() => start(false)}><Fx />Start the challenge<Arrow /></button><label className="d-tick"><input type="checkbox" checked={!timed} onChange={e => setTimed(!e.target.checked)} /><span>Without the timer</span></label></div></div>}
      {playing && <div className="s-play">
        <p className="s-count"><span>Name {at + 1} of {rounds.length}</span><span className="u-lab">Recorded, real Patram 1.5</span></p>
        <div className="s-bar" aria-hidden="true">{timed && running && <i key={at} style={{ animationDuration: SECONDS + "s" }} />}</div>
        <div className="s-pair" key={at}><div><span className="u-lab">Printed on the form</span><img src={r.image} alt={`The printed name: ${r.printed}`} /></div><div><span className="u-lab">Patram’s answer</span><p className="s-answer" aria-live="polite">{r.answer}</p></div></div>
        <div className="s-keys"><button className="u-key" onClick={() => answer("same")}><Fx /><kbd>←</kbd>The same</button><button className="u-key" onClick={() => answer("different")}><Fx />Different<kbd>→</kbd></button></div></div>}
      {done && <div className="s-end">
        <h2>{missed.length ? `${missed.length} wrong ${missed.length === 1 ? "name" : "names"} got past you.` : "You caught every one."} None got past Yathavat.</h2>
        <ul className="s-score"><li><span className="u-lab">You</span><b className={missed.length ? "mismatch" : "exact"}>{caught} of {WRONG.length}</b><small>wrong names caught{fair < RIGHT.length ? `, and ${fair} of ${RIGHT.length} right ones passed` : ""}</small></li>
          <li><span className="u-lab">Patram on its own</span><b className="mismatch">0 of {WRONG.length}</b><small>it gave no warning on any of them</small></li>
          <li><span className="u-lab">Yathavat</span><b className="exact">{held} of {WRONG.length}</b><small>sent to a person, and {passed} of {RIGHT.length} right ones accepted</small></li></ul>
        <ol className="s-list">{rounds.map((x, i) => { const ok = x.wrong ? said[i] === "different" : said[i] === "same"; return <li key={x.id} className={ok ? "ok" : "no"}><span className="s-mark" title={ok ? "You were right" : said[i] === "late" ? "Time ran out" : "You missed this"}>{ok ? <Exact size={14} /> : <Differs size={14} />}</span>
          <span><small>Printed</small><b className="u-val"><Side r={x} side="a" /></b></span><span><small>Patram</small><b className="u-val"><Side r={x} side="b" /></b></span><em>{ok ? "" : said[i] === "late" ? "Time ran out" : "You missed this"}</em></li>; })}</ol>
        <p className="u-dim">We chose these eight. Patram got {PILOT.names.wrong} of {PILOT.names.total} names wrong in our pilot and practice runs. A person who checks hundreds of forms has to catch every one.</p>
        <div className="b-actions"><button className="u-key primary" onClick={onDesk}><Fx />See how Yathavat checks<Arrow /></button><button className="u-key ghost" onClick={() => start(true)}><Fx />Try again</button></div></div>}
    </section>
  );
});
