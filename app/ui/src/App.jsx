/* Yathavat (यथावत): did the AI copy it verbatim?
   It never corrects a value: it shows where a copy differs and lets a person decide.
   <App /> needs no server. <App server="" accessKey="..." /> also connects the live Patram tests of the Yathavat server at that address. */
import { LazyMotion, MotionConfig, domMax } from "framer-motion";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Backdrop from "./components/Backdrop.jsx";
import BenchHeader, { TABS } from "./components/BenchHeader.jsx";
import Catches from "./components/Catches.jsx";
import Colophon from "./components/Colophon.jsx";
import Overview from "./components/Overview.jsx";
import Palette from "./components/Palette.jsx";
import PressDriftCanvas from "./components/PressDriftCanvas.jsx";
import { Frame, Page } from "./components/marks.jsx";
import PageCheck from "./components/PageCheck.jsx";
import ProofBay, { MarksToggle, ViewSwitch } from "./components/ProofBay.jsx";
import ResultsView from "./components/ResultsView.jsx";
import Tour from "./components/Tour.jsx";
import TabBar from "./components/TabBar.jsx";
import VerdictDock, { celebrate } from "./components/VerdictDock.jsx";
import { CATCHES, INVOICE, PILOT, RECORDS, diff, firstFault } from "./data/cases.js";
import { isExactCopy } from "./data/exact.js";
import { Fx, VERDICT, VIEWS, provenance, useDetent } from "./lib.jsx";
import LiveCheck from "./live/LiveCheck.jsx";
import LiveName from "./live/LiveName.jsx";
import LivePicture from "./live/LivePicture.jsx";
import { useServer } from "./live/useServer.js";
import { PICTURES, TryIt } from "./page.jsx";
import Desk, { STEPS } from "./desk/Desk.jsx";
import CSS from "./styles/bench.css";
import DESK from "./styles/desk.css";
import SHOW from "./styles/show.css";
import { startPointerField } from "./utils/pointerField.js";
import { applyTheme, irisReveal, readTheme, saveTheme } from "./utils/theme.js";

const TITLE = document.title;       // the page's own title, shown on Overview
/* Every section has an address, so it can be linked to and the Back button works. */
const ROUTES = { overview: [-1], form: [4, "form"], own: [4, "own"], stack: [4, "stack"], compare: [4, "compare"], review: [4, "review"], fool: [4, "fool"], record: [4, "record"], benchmarks: [3], switches: [3, null, "switches"], typos: [3, null, "typos"], diffs: [2], name: [0], page: [1], spot: [-1, null, "spot"], tour: [-1] };
const routeOf = (tab, step) => (tab === 4 ? step : { "-1": "overview", 0: "name", 1: "page", 2: "diffs", 3: "benchmarks" }[tab]);
const asked = () => { const r = window.location.hash.slice(1); return Object.hasOwn(ROUTES, r) ? r : "overview"; };
const Empty = { cols: [], codepoints: 0, copied: 0, exact: 0, confusable: 0, mismatch: 0 };

export default function App({ server = null, accessKey = "" }) {
  const [tab, setTab] = useState(() => ROUTES[asked()][0]), [extra, setExtra] = useState([]), [at, setAtRaw] = useState(0), [pick, setPick] = useState(null), [ledger, setLedger] = useState([]);
  const [text, setTextRaw] = useState(INVOICE), [pagePick, setPagePick] = useState(null), [check, setCheck] = useState(null);
  const [view, setViewRaw] = useState(VIEWS[0]), [refused, setRefused] = useState(0), { on: sound, toggle, beep } = useDetent();
  const [palette, setPalette] = useState(false), [pinned, setPinned] = useState(false), [alt, setAlt] = useState(false), marks = pinned || alt;
  const toggleMarks = useCallback(() => setPinned(x => !x), []), closePalette = useCallback(() => setPalette(false), []);
  useEffect(() => {
    const key = e => { if (e.key !== "Alt") return; e.preventDefault(); setAlt(e.type === "keydown"); }, off = () => setAlt(false);
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("blur", off);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", off); };
  }, []);
  const root = useRef(null);
  useEffect(() => startPointerField(root.current), []);
  const [theme, setTheme] = useState(readTheme), wanted = useRef(theme);
  useEffect(() => applyTheme(wanted.current), []);
  const [step, setStep] = useState(() => ROUTES[asked()][1] || "form"), [touring, setTouring] = useState(() => asked() === "tour");
  const api = useServer(server, accessKey), standin = api.status?.mode === "standin";

  const records = useMemo(() => [...RECORDS, ...extra], [extra]), rec = records[Math.min(at, records.length - 1)], waiting = rec.state && rec.state !== "done";
  const d = useMemo(() => (waiting ? Empty : diff(rec.source, rec.copy)), [rec.source, rec.copy, waiting]);
  const later = useDeferredValue(text), pd = useMemo(() => diff(later.source, later.copy), [later]);
  const judged = useMemo(() => Object.fromEntries(ledger.map(x => [x.id, x.verdict])), [ledger]);
  const sel = Math.min(pick ?? firstFault(d), Math.max(0, d.cols.length - 1)), pageSel = Math.min(pagePick ?? firstFault(pd), Math.max(0, pd.cols.length - 1));

  const run = useRef(""), catches = useRef(0), cue = useRef(0);
  catches.current = extra.filter(r => r.id.startsWith("catch-")).length;
  const setAt = useCallback(i => { setAtRaw(i); setPick(null); beep(1500); }, [beep]);
  const onPick = useCallback(i => { setPick(i); beep(); }, [beep]), onPagePick = useCallback(i => { setPagePick(i); beep(); }, [beep]);
  const setView = useCallback(v => { setViewRaw(v); beep(1300); }, [beep]);
  const toggleTheme = useCallback((x, y) => {
    wanted.current = wanted.current === "dark" ? "light" : "dark";       // two quick presses both count, even while the first circle is still opening
    saveTheme(wanted.current);
    irisReveal(x, y, wanted.current, () => { applyTheme(wanted.current); flushSync(() => setTheme(wanted.current)); });
    beep(1200);
  }, [beep]);
  const setText = useCallback(t => { setTextRaw(t); setPagePick(null); }, []);
  const show = useCallback(i => { setTab(i); beep(1100); window.scrollTo(0, 0); }, [beep]);
  const home = useCallback(() => {       // the brand: back to Overview, gliding to the top unless reduced motion is asked for
    setTab(-1); beep(1100);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [beep]);
  useEffect(() => { document.title = tab < 0 ? TITLE : `${TABS.find(t => t[0] === tab)[1]} · Yathavat`; }, [tab]);
  const place = useRef(null);
  const land = useCallback(id => requestAnimationFrame(() => requestAnimationFrame(() => { const el = id && document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (document.querySelector(".b-head")?.offsetHeight || 0) - 14, behavior: "instant" }); })), []);
  const go = useCallback(name => { const [t, s, id] = ROUTES[name]; if (s) setStep(s); show(t); place.current = id ? name : null; land(id); }, [show, land]);
  useEffect(() => {       // the address follows the page
    const now = asked(), name = place.current && ROUTES[place.current][0] === tab ? place.current : routeOf(tab, step), there = ROUTES[now][0] === tab && (tab !== 4 || ROUTES[now][1] === step);
    if (now === name || (there && !place.current)) { place.current = null; return; }
    place.current = null;
    try { window.history.pushState(null, "", name === "overview" ? window.location.pathname + window.location.search : "#" + name); } catch { /* a page inside another page may not be allowed to */ }
  });
  useEffect(() => {       // and the page follows the address
    const on = () => { const name = asked(), [t, s, id] = ROUTES[name]; if (s) setStep(s); setTab(t); place.current = id ? name : null; if (name === "tour") setTouring(true); land(id); };
    window.addEventListener("popstate", on);
    const first = ROUTES[asked()][2], moved = ["wheel", "pointerdown", "keydown"], stop = () => { waits.forEach(clearTimeout); moved.forEach(k => window.removeEventListener(k, stop)); };
    const waits = first ? [0, 250, 700, 1200].map(ms => setTimeout(() => land(first), ms)) : [];       // fonts and charts still push things down, until the visitor moves
    if (first) moved.forEach(k => window.addEventListener(k, stop, { passive: true }));
    return () => { stop(); window.removeEventListener("popstate", on); };
  }, [land]);
  const startTour = useCallback(() => setTouring(true), []), endTour = useCallback(() => setTouring(false), []);
  const pageId = "page/" + later.source + "/" + later.copy;
  const verdict = useCallback(k => {
    const on = tab === 1 ? { id: pageId, ...later, d: pd } : { ...rec, d };
    if (tab < 0 || tab > 1 || (tab === 0 && waiting) || (tab === 1 && (later !== text || !pd.cols.length))) return;
    if (k === "accept" && !isExactCopy(on.d)) { setRefused(x => x + 1); beep(240); return; }
    setLedger(all => [{ id: on.id, by: "You", source: on.source, copy: on.copy, verdict: k, confusable: on.d.confusable, mismatch: on.d.mismatch }, ...all.filter(x => x.id !== on.id)]);
    if (k === "accept") celebrate();
    beep(700);
  }, [tab, later, text, pageId, pd, rec, d, waiting, beep]);
  const keys = useRef(null);
  keys.current = e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(x => !x); return; }
    if (palette) return;
    const slider = e.target.type === "range", step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.defaultPrevented || e.repeat && !e.key.startsWith("Arrow") || e.ctrlKey || e.metaKey || e.altKey || tab < 0 || tab > 1 || (!slider && e.target.closest?.("input,select,textarea,.u-scroll")) || (slider && step)) return;
    const k = Object.keys(VERDICT)[["1", "2", "3"].indexOf(e.key)], cols = (tab ? pd : d).cols;
    if (k) { e.preventDefault(); verdict(k); }
    else if (step && cols.length) { e.preventDefault(); (tab ? onPagePick : onPick)(Math.max(0, Math.min(cols.length - 1, (tab ? pageSel : sel) + step))); }
  };
  useEffect(() => { const on = e => keys.current(e); window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); }, []);
  const inspect = useCallback(c => {
    const id = "catch-" + c.id, there = records.findIndex(r => r.id === id);
    if (there < 0) setExtra(x => [...x.filter(r => r.id.startsWith("catch-")), { id, page: c.id, title: `Catch ${c.id}`, kind: "recorded", field: "Student name", source: c.source, copy: c.copy, picture: api.status ? api.image(`recorded/${c.id}/page`) : PICTURES ? `${PICTURES}${c.id}.webp` : null, origin: `Recorded from Patram 1.5 on fictional pilot page ${c.id}.` }, ...x.filter(r => !r.id.startsWith("catch-"))]);
    setAt(there < 0 ? RECORDS.length + catches.current : there); show(0);
  }, [records, setAt, show, api.status, api.image]);
  const forms = useCallback(j => {
    const over = !["queued", "running"].includes(j.state), fresh = j.forms.map((f, i) => ({ id: `${j.id}-${i}`, title: f.style, field: "Student name", source: j.name, copy: f.value || "", kind: standin ? "standin" : "live", state: f.result === "failed" || (over && f.state !== "done") ? "failed" : f.state,
      origin: standin ? (f.result === "missing" ? "Stand-in model returned no value on this fictional form. It isn’t Patram." : "The stand-in, not Patram, read this fictional form.")
        : "Patram " + (f.result === "missing" ? "found no name on this fictional form." : "read this fictional form."), picture: api.image(`jobs/${j.id}/images/form${i}`), check: over && f.state === "done" && f.result !== "failed" ? `jobs/${j.id}/forms/${i}/check` : null }));
    const base = RECORDS.length + catches.current, hit = j.forms.findIndex(f => f.result === "changed");
    setExtra(x => [...x.filter(r => r.id.startsWith("catch-")), ...fresh]);
    if (run.current !== j.id) { run.current = j.id; setAt(base); }
    if (over && hit > 0) { setAtRaw(now => (now === base ? base + hit : now)); setPick(null); }       // show a changed copy, unless the person has moved on
  }, [api.image, setAt, standin]);
  const onCheck = useCallback(path => setCheck({ tab: 0, start: () => api.call(path, { method: "POST" }) }), [api.call]);
  const onPicture = useCallback(start => setCheck({ tab: 1, start }), []);
  const toBench = useCallback(() => show(0), [show]);
  const jumps = [
    { group: "Start", label: "Take the 2-minute tour", run: startTour },
    { group: "Proof", label: "Switch the checks off", run: () => go("switches") },
    { group: "Proof", label: "Every possible typo", run: () => go("typos") },
    { group: "Start", label: "Can you spot it?", run: () => go("spot") },
    ...TABS.map(([i, label]) => ({ group: "Tab", label, run: () => show(i) })),
    ...STEPS.map(([k, label]) => ({ group: "Form desk", label, run: () => { setStep(k); show(4); } })),
    ...CATCHES.map(c => ({ group: "Recorded catch", label: c.id, run: () => inspect(c) })),
    ...RECORDS.map((r, i) => ({ group: "Sample", label: r.title, run: () => { setAt(i); show(0); } })),
    ...VIEWS.map(v => ({ group: "View", label: v, run: () => setView(v) })),
    { group: "Theme", label: "Toggle light / dark theme", run: () => { const r = document.querySelector(".b-theme").getBoundingClientRect(); toggleTheme(r.x + r.width / 2, r.y + r.height / 2); } },
  ];
  const toDesk = useCallback(() => { setStep("form"); show(4); }, [show]);
  const toSpecimen = useCallback(() => { setAt(0); show(0); }, [setAt, show]);
  /* The keys in the footer. They act on the name check or the page audit, opening the name check first from any other view, and bring what changed into sight. */
  const reveal = (what, then) => requestAnimationFrame(() => { const el = root.current.querySelector("main>div:not([hidden]) " + what); if (el) { el.scrollIntoView({ block: "nearest" }); then?.(el); } });
  const offsetKey = step => {
    const on = tab === 1 ? 1 : 0, cols = (on ? pd : d).cols;
    if (tab !== on) show(on);
    if (cols.length) (on ? onPagePick : onPick)(Math.max(0, Math.min(cols.length - 1, (on ? pageSel : sel) + step)));
    reveal(".b-lens");
  };
  const verdictKey = () => {       // shows where the three verdicts are. It records nothing.
    if (tab !== 0 && tab !== 1) show(0);
    reveal(".u-gate", gate => {
      gate.querySelector("button").focus({ preventScroll: true });
      gate.dataset.cue = ""; clearTimeout(cue.current); cue.current = setTimeout(() => delete gate.dataset.cue, 1400);
    });
  };
  const marksKey = () => {
    if (tab < 0 || tab > 2) show(0);
    if (!pinned && view !== VIEWS[0]) setView(VIEWS[0]);       // hidden marks are drawn on the rendered text only
    toggleMarks();
  };
  const toPicture = () => document.querySelector("[aria-label='Check a picture']").scrollIntoView({ block: "start" });

  const state = api.status ? api.status.model : "off";
  const mode = !api.status ? "Recorded answers" : { ready: standin ? "Stand-in model" : "Patram 1.5 live", loading: "Patram is loading", failed: "Patram didn’t load", off: "Recorded answers" }[api.status.model];
  const liveName = useMemo(() => (api.ready ? <LiveName api={api} onForms={forms} standin={standin} /> : <p className="b-offline">The typed-name test on six forms needs a server with Patram. This copy shows recorded and fictional records. <TryIt /></p>), [api.ready, api.call, forms, standin]);
  const livePage = useMemo(() => (api.ready ? <LivePicture api={api} onCheck={onPicture} standin={standin} /> : null), [api.ready, api.call, onPicture, standin]);
  const checking = i => check?.tab === i && <LiveCheck key={i} standin={standin} api={api} start={check.start} onAgain={i === 1 ? onPicture : null} />;
  const now = Math.min(at, records.length - 1), from = provenance(rec, standin);
  const invoice = later.source === INVOICE.source && later.copy === INVOICE.copy;
  const dock = (tab === 0 || tab === 1) && <VerdictDock key={tab} source={tab ? later.source : rec.source} copy={tab ? later.copy : rec.copy}
    provenance={tab ? (invoice ? "Fictional invoice, we wrote both sides" : "Text entered in this browser") : `${provenance(rec, standin).long}. ${rec.origin}`} d={tab ? pd : d} state={tab ? null : rec.state === "done" ? null : rec.state} mine={judged[tab ? pageId : rec.id]} onVerdict={verdict} refused={refused} />;
  return (
    <LazyMotion features={domMax} strict><MotionConfig reducedMotion="user">
      <div className="b-app" ref={root}>
        <style>{CSS}</style><style>{DESK}</style><style>{SHOW}</style>
        <Backdrop />
        <PressDriftCanvas />
        <Palette open={palette} onClose={closePalette} items={jumps} />
        <BenchHeader mode={mode} state={standin ? "standin" : state} sound={sound} onSound={toggle} theme={theme} onTheme={toggleTheme} tab={tab} onTab={show} onHome={home} onPalette={() => setPalette(true)} />
        {standin && <p className="b-standin">A stand-in is answering instead of Patram, and it changes some spellings on purpose. Live answers here are fake. Recorded answers and measured results are real.</p>}
        <main>
          <div className="b-home" hidden={tab !== -1}><Overview open={tab === -1} onDesk={toDesk} onSpecimen={toSpecimen} onTour={startTour} onGo={go} /></div>
          <div className="b-test" hidden={tab !== 0}>
            <header className="b-viewHead"><h1>Name check</h1><p><b>{rec.title}</b><span className="long">{from.long}</span><span className="short">{from.short}</span></p></header>
            <ProofBay records={records} at={now} setAt={setAt} judged={judged} rec={rec} source={from} d={d} view={view} onView={setView} sel={sel} onPick={onPick} onCheck={onCheck} verdict={tab === 0 && dock} marks={marks} onMarks={toggleMarks} />
            <aside className="b-run" aria-labelledby="runHead"><h2 id="runHead">Typed-name test</h2>{liveName}</aside>
          </div>
          {tab === 0 && checking(0)}
          <div className="b-tab" hidden={tab !== 1}>
            <TabBar title="Page audit" note="Paste a text and an AI’s copy of it. The comparison runs in your browser, and nothing is sent anywhere.">
              <MarksToggle marks={marks} onMarks={toggleMarks} />
              {tab === 1 && <ViewSwitch view={view} onView={setView} id="pageViewPill" />}
              <button className="u-key small" onClick={() => setText(INVOICE)}><Fx /><Page size={14} />Load fictional invoice</button>
              {api.ready && <button className="u-key small primary" onClick={toPicture}><Fx /><Frame size={14} />Check a picture</button>}
            </TabBar>
            <PageCheck text={text} setText={setText} d={pd} sel={pageSel} onPick={onPagePick} live={livePage} view={view} verdict={tab === 1 && dock} marks={marks} />{checking(1)}
          </div>
          <div className="b-tab" hidden={tab !== 2}>
            <TabBar title="Flagged diffs" note={`Recorded from real Patram 1.5 on our fictional pages, with no warning. It got ${PILOT.names.wrong} of ${PILOT.names.total} names wrong in our pilot and practice runs. Offsets count from 0.`}><MarksToggle marks={marks} onMarks={toggleMarks} />{tab === 2 && <ViewSwitch view={view} onView={setView} id="catchViewPill" />}</TabBar>
            <Catches onInspect={inspect} view={view} marks={marks} />
          </div>
          <div className="b-tab" hidden={tab !== 3}>
            <TabBar title="Benchmarks" note="Recorded verdicts are Yathavat’s decisions on real, recorded Patram answers. Yours are added on top."><button className="u-key small" onClick={toBench}><Fx />Judge records</button></TabBar>
            <ResultsView ledger={ledger} view={view} open={tab === 3} />
          </div>
          <div className="b-tab" hidden={tab !== 4}><Desk api={api} standin={standin} open={tab === 4} step={step} setStep={setStep} /></div>
        </main>
        {touring && <Tour go={go} onClose={endTour} />}
        <Colophon marks={marks} onOffset={offsetKey} onVerdict={verdictKey} onMarks={marksKey} onJump={() => setPalette(true)} />
      </div>
    </MotionConfig></LazyMotion>
  );
}
