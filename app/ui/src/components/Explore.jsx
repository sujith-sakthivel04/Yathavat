/* The rest of the way in: the scores, and one door to every feature. */
import { memo } from "react";
import { FINAL } from "../data/cases.js";
import { Fx } from "../lib.jsx";
import { NOTEBOOK } from "../page.jsx";
import { Arrow } from "./marks.jsx";

const DOORS = [
  ["Check a document", [["form", "Watch a form being checked", "Every field boxed, with a replay of each decision"], ["stack", "Many pages at once", "The good pages pass, a person sees the rest"], ["compare", "Compare two documents", "A form and a certificate, letter by letter"], ["review", "Review desk", "Confirm or reject. Nobody can type a new value"]]],
  ["See the proof", [["switches", "Switch the checks off", "See which mistakes would get through"], ["benchmarks", "Final scores", "All four tests, and where it falls short"], ["typos", "Every possible typo", "192,946 planted mistakes on one map"], ["diffs", "Patram’s real mistakes", "Recorded, with no warning given"]]],
  ["Try to break it", [["fool", "Try to fool it", "Rare names, tricks and faded pages"], ["record", "Tamper with the record", "Change one letter and watch it turn red"], ["name", "Name check", "Inspect one value, codepoint by codepoint"], ["page", "Page audit", "Paste any text and an AI’s copy of it"]]],
];

export const Scores = memo(({ onGo }) => (
  <section className="e-scores" aria-label="Final scores"><h2>Wrong values accepted</h2>
    <ul>{FINAL.sets.map(s => <li key={s.name}><span>{s.name}</span><p><span><b className="mismatch">{s.patram}</b><small>Patram alone</small></span><span><b className={s.ours ? "mismatch" : "exact"}>{s.ours}</b><small>Yathavat</small></span></p><small className="e-share">Yathavat accepted {s.accepted}% without a person</small></li>)}</ul>
    <button className="d-link" onClick={() => onGo("benchmarks")}>See every score and its limits</button></section>
));

export const Doors = memo(({ onGo }) => (
  <section className="e-doors" aria-label="Everything you can try"><h2>Everything you can try</h2>
    <div>{DOORS.map(([group, list]) => <section key={group}><h3>{group}</h3>{list.map(([to, name, what]) => <button key={to} onClick={() => onGo(to)}><Fx /><span><b>{name}</b><small>{what}</small></span><Arrow /></button>)}</section>)}</div>
    <button className="e-own" onClick={() => onGo("own")}><span><b>Test it on your own page, with any AI</b><small>Bring a photo and paste what an AI said. It runs in your browser, with no login and nothing uploaded.</small></span><Arrow size={20} /></button>
    {NOTEBOOK && <p className="u-dim e-kaggle"><a href={NOTEBOOK} target="_blank" rel="noreferrer">Or run the full check with real Patram 1.5 on a free Kaggle GPU</a></p>}</section>
));
