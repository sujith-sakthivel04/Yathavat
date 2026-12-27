/* Bring any page and what any AI said is on it. The second reader runs in this browser, so the page never leaves it. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Fx, plural } from "../lib.jsx";
import { Arrow, Exact } from "../components/marks.jsx";
import { diff } from "../data/cases.js";
import { Picker } from "../desk/parts.jsx";
import { TryIt } from "../page.jsx";
import { decide } from "./decide.js";

const SAMPLE = { image: "desk/P27B-seen.webp", name: "Student Name", answer: "Rakshit Sharma" }, MOST = 1800, VERDICT = { accept: "Accepted", review: "Needs a person" };
const shown = c => (c === " " ? "\u00a0" : c || "\u00a0");
let worker = null, count = 0; const waiting = new Map(), watchers = new Set();
/* One reader for the whole visit. It starts the first time a page is brought. */
function ask(what, more = {}, move = []) {
  if (!worker) {
    worker = new Worker("own/worker.js");
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (data.type === "done" || data.type === "failed") { waiting.delete(data.id); data.type === "done" ? w?.ok(data) : w?.no(new Error(data.message)); } else watchers.forEach(f => f(data)); };
    worker.onerror = () => { waiting.forEach(w => w.no(new Error("The reader couldn’t start in this browser."))); waiting.clear(); worker?.terminate(); worker = null; };
  }
  const id = ++count;
  return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker.postMessage({ do: what, id, ...more }, move); });
}
const canvasOf = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
async function drawn(file) {
  let img; try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("This picture couldn’t be opened. Try a PNG, JPEG or WebP."); }
  const r = Math.min(1, MOST / Math.max(img.width, img.height)), c = canvasOf(Math.max(1, Math.round(img.width * r)), Math.max(1, Math.round(img.height * r))), x = c.getContext("2d");
  x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); img.close();
  return c;
}
const turned = from => { const c = canvasOf(from.height, from.width), x = c.getContext("2d"); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(from, 0, 0); return c; };

function Letters({ answer, saw, moving }) {
  const cols = diff(saw, answer).cols;
  return <div className={"o-letters" + (moving ? " moving" : "")} role="img" aria-label={`The AI’s answer: ${answer}. The second reader saw: ${saw || "nothing"}.`}>{[["b", "The AI’s answer"], ["a", "Second reader"]].map(([k, who]) => <div key={k}><small>{who}</small>
    <p className={k}>{cols.map((c, i) => <span key={i} className={c.s === "exact" ? "" : c[k] ? "off" : "off gap"} style={{ animationDelay: Math.min(i, 24) * 45 + "ms" }}>{shown(c[k])}</span>)}</p></div>)}</div>;
}

export default function OwnPage({ open }) {
  const [page, setPage] = useState(null), [busy, setBusy] = useState(null), [fault, setFault] = useState(""), [pick, setPick] = useState(null), [answer, setAnswer] = useState(""), [result, setResult] = useState(null), [step, setStep] = useState(3), [past, setPast] = useState([]);
  const source = useRef(null), flat = useRef(null), turnNo = useRef(0), field = useRef(null), card = useRef(null), spot = page?.spots.find(s => s.id === pick);
  useEffect(() => { const on = d => setBusy(b => b && (d.type === "loading" ? { ...b, share: d.share } : { ...b, share: 1, at: d.at, of: d.of })); watchers.add(on); return () => watchers.delete(on); }, []);
  useEffect(() => () => { if (page) URL.revokeObjectURL(page.url); }, [page?.url]);
  useEffect(() => { if (step >= 3) return; const t = setTimeout(() => setStep(s => s + 1), [1000, 900, 1700][step]); return () => clearTimeout(t); }, [step]);
  useEffect(() => {                                                      // on a phone the result opens below the page
    const el = card.current; if (!result || step !== (matchMedia("(prefers-reduced-motion:reduce)").matches ? 3 : 2) || !el) return;
    const b = el.getBoundingClientRect(); if (b.bottom > window.innerHeight || b.top < 0) el.scrollIntoView({ block: b.height > window.innerHeight - 90 ? "start" : "center", behavior: "smooth" });
  }, [step, result]);
  const read = async (canvas, sample) => {
    const mine = ++turnNo.current; setFault(""); setPage(null); setPick(null); setResult(null); setPast([]); setAnswer(""); setBusy({ share: 0 }); source.current = canvas;
    try {
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height), r = await ask("page", { w: canvas.width, h: canvas.height, rgba: data }, [data.buffer]);
      if (mine !== turnNo.current) return;
      const c = canvasOf(r.w, r.h); c.getContext("2d").putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0); flat.current = c;
      const url = URL.createObjectURL(await new Promise(ok => c.toBlob(ok, "image/jpeg", .9)));
      if (mine !== turnNo.current) return URL.revokeObjectURL(url);
      setPage({ url, w: r.w, h: r.h, spots: r.spots, sideways: r.sideways, sample });
      if (sample) { setPick(r.spots.find(s => s.name === SAMPLE.name)?.id ?? null); setAnswer(SAMPLE.answer); }
    } catch (e) { if (mine === turnNo.current) setFault(`${e.message} Check your connection and try again.`); } finally { if (mine === turnNo.current) setBusy(null); }
  };
  const take = async ([file]) => { const mine = ++turnNo.current; setBusy({ share: 0 }); setPage(null); setFault(""); try { const c = await drawn(file); if (mine === turnNo.current) read(c); } catch (e) { if (mine === turnNo.current) { setBusy(null); setFault(e.message); } } };
  const sample = async () => { setFault(""); setBusy({ share: 0 }); try { const r = await fetch(SAMPLE.image); read(await drawn(await r.blob()), true); } catch { setBusy(null); setFault("The sample page didn’t load. Check your connection and try again."); } };
  const choose = id => { setPick(id); setResult(null); setStep(3); if (id !== pick) setAnswer(""); if (matchMedia("(hover:hover)").matches) field.current?.focus({ preventScroll: true }); };
  const check = async e => {
    e.preventDefault(); if (!spot || !answer.trim() || busy) return;
    const mine = turnNo.current, said = answer; setFault(""); setBusy({ share: 1, value: true }); setResult(null);
    try {
      const v = await ask("value", { box: spot.box }); if (mine !== turnNo.current) return;
      const [x0, y0, x1, y1] = spot.box, p = 6, c = canvasOf(x1 - x0 + 2 * p, y1 - y0 + 2 * p); c.getContext("2d").drawImage(flat.current, p - x0, p - y0);
      const r = { ...decide(said, v.text, v.photo), said: said.trim(), saw: v.text, crop: c.toDataURL(), name: spot.name || "This value", id: spot.id };
      setResult(r); setPast(l => [r, ...l.filter(x => x.id !== r.id)]); setStep(matchMedia("(prefers-reduced-motion:reduce)").matches ? 3 : 0);
    } catch (err) { setFault(err.message); } finally { if (mine === turnNo.current) setBusy(null); }
  };
  const close = useCallback(() => setStep(3), []), done = result && step >= 3, at = ([x0, y0, x1, y1], g) => ({ left: `${(x0 - g) / page.w * 100}%`, top: `${(y0 - g) / page.h * 100}%`, width: `${(x1 - x0 + 2 * g) / page.w * 100}%`, height: `${(y1 - y0 + 2 * g) / page.h * 100}%` });
  useEffect(() => { if (!open) close(); }, [open, close]);
  const verdict = id => past.find(x => x.id === id)?.outcome || "";
  return (
    <div className="o-own">
      <div className="o-page">
        {!page && <div className="o-bring">
          <h2>Bring any page and any AI’s answer</h2>
          <p>Use a photo or screenshot with clear, printed English. Then paste what Patram, ChatGPT, Gemini or any other AI said is on it.</p>
          <Picker disabled={!!busy} label="Choose a photo or screenshot" onFault={setFault} onFiles={take} />
          <button className="u-key ghost" disabled={!!busy} onClick={sample}><Fx />Use our sample page<Arrow size={14} /></button>
          <p className="u-dim"><b>Your page stays on this device.</b> The reader comes to your browser instead: about 46 MB, the first time only. Please don’t use real identity documents in public places.</p></div>}
        {busy && !busy.value && <div className="o-wait" role="status"><b>{!busy.share ? "Starting the reader" : busy.share < 1 ? `Fetching the reader, ${Math.round(busy.share * 100)}%` : busy.of ? `Reading line ${busy.at + 1} of ${busy.of}` : "Looking for text on the page"}</b><i style={{ transform: `scaleX(${busy.share < 1 ? busy.share : busy.of ? (busy.at + 1) / busy.of : .02})` }} /></div>}
        {page && <><div className="b-paper d-page o-sheet"><img src={page.url} alt="Your page" />
          {page.spots.map(s => <button key={s.id} className={`o-spot ${verdict(s.id)}`} style={at(s.box, page.w / 260)} aria-pressed={s.id === pick} aria-label={`${s.name || "Line"}, place ${s.id + 1} on the page`} onClick={() => choose(s.id)} />)}
          {result && step < 3 && <div className="d-replay at2" aria-hidden="true">{step === 0 && <i className="d-scan" />}{step > 0 && <i className="d-spot" style={at(spot.box, page.w / 90)} />}</div>}</div>
          <div className="o-tools"><button className="u-key small ghost" disabled={!!busy} onClick={() => read(turned(source.current))}><Fx />Turn the page</button><button className="u-key small ghost" disabled={!!busy} onClick={() => { turnNo.current++; setPage(null); setResult(null); setPick(null); setFault(""); }}><Fx />Use another page</button></div>
          {page.sideways && <p className="u-note confusable">This page seems to lie on its side. Turn it until you can read it.</p>}
          {!page.spots.length && <p className="u-note confusable">No printed text was found. Try a sharper photo, taken from closer.</p>}</>}
      </div>
      <div className="o-side">
        {!page && <ol className="o-steps"><li><b>Bring a page</b><span>A photo or a screenshot</span></li><li><b>Press one value on it</b><span>A name, a number or a date</span></li><li><b>Paste what the AI said</b><span>See which letter differs, if any</span></li></ol>}
        {page && page.spots.length > 0 && <form onSubmit={check}>
          <h2>{spot ? spot.name || "This value" : "Which value?"}</h2>
          <p className="u-dim">{spot ? "What did the AI say is printed there?" : "Point at one value on the page, such as a name or a number, and press it."}</p>
          {spot && <><label className="b-input"><span className="u-lab">{page.sample && spot.name === SAMPLE.name ? "Filled in with a recorded Patram 1.5 answer" : "The AI’s answer, pasted exactly"}</span><input ref={field} className="u-val" value={answer} maxLength={120} spellCheck={false} autoComplete="off" autoCapitalize="off" autoCorrect="off" onChange={e => { setAnswer(e.target.value); setResult(null); setStep(3); }} /></label>
            <button className="u-key primary" disabled={!answer.trim() || !!busy}><Fx />{busy?.value ? "Reading that spot" : "Check it"}<Arrow /></button></>}</form>}
        {result && step > 0 && <section className="b-paper o-result" aria-live="polite" ref={card}><img className="o-crop" src={result.crop} alt="The printed value, enlarged" />
          {step > 1 && <Letters key={result.said + result.id} answer={result.said} saw={result.saw} moving={step < 3} />}
          {done ? <><strong className={"d-stamp o-stamp " + result.outcome}>{VERDICT[result.outcome]}</strong><p>{result.outcome === "accept" ? "Both readings match, letter for letter." : result.reasons.join(". ") + "."}</p>
            {result.outcome === "accept" && /[Il1O0]/.test(result.said) && /\d/.test(result.said) && /\p{L}/u.test(result.said) && <p className="u-dim">In codes, still look at I, l, 1, O and 0 yourself. Two readers can confuse them in the same way.</p>}
            {result.outcome === "review" && <p className="u-dim">Yathavat doesn’t say which reading is right. A person looks at the print.</p>}</> : <button className="u-key small ghost" onClick={close}><Fx />Skip</button>}</section>}
        {done && past.length > 1 && <ul className="o-past" aria-label="Checked on this page">{past.map(x => <li key={x.id}><span>{x.name}</span><b className="u-val">{x.said}</b><em className={x.outcome}>{VERDICT[x.outcome]}</em></li>)}</ul>}
        {done && <p className="u-dim">Press another value on the page to go on. {plural(past.length, "value")} checked so far.</p>}
        {fault && <p className="u-note fault" role="alert">{fault}</p>}
        <details className="u-more"><summary>How this differs from our scored tests</summary><p className="u-dim">The OCR models are the ones from our scored tests, but this browser version is new and our scores don’t cover it. You point at the value yourself, and the look-alike check that needs Tesseract is missing. Both readers can still make the same mistake. For the full check with real Patram: <TryIt say="open the Kaggle notebook" fallback="see our Kaggle notebook" />.</p></details>
      </div>
    </div>
  );
}
