/* Everything the form desk holds: the checked pages, the comparisons, the tricks and the record. It stays in this browser and goes when the page is closed. */
import { useCallback, useMemo, useRef, useState } from "react";
import READY from "../data/desk.json";
import { FINAL } from "../data/cases.js";
import { MAX_FILE, carried } from "./carried.js";
import { CHOICES, add } from "./record.js";

const caseId = (sheet, field) => sheet.id + "/" + field.key;
/* The record starts with the ready examples, each marked as one, so there is always something to export and verify. */
const withDecisions = (state, sheet) => sheet.fields.reduce(({ log, entry }, f) => (f.record ? { log: add(log, f.record), entry: { ...entry, [caseId(sheet, f)]: log.length + 1 } } : { log, entry }), state);
export const MAX_STACK = 20;
const EMPTY = { log: [], entry: {} };
const start = () => [...READY.sheets, ...READY.compares.flatMap(c => c.sheets), ...READY.stacks.flatMap(s => s.sheets)].reduce(withDecisions, EMPTY);
/* A read image is fetched once and kept here, because the server drops a result after a while. */
const keep = async url => { try { const r = await fetch(url); return r.ok ? URL.createObjectURL(await r.blob()) : url; } catch { return url; } };

export function useDesk(api, standin) {
  const from = standin ? "standin" : "live";
  const [sheets, setSheets] = useState(READY.sheets), [compares, setCompares] = useState(READY.compares), [fools, setFools] = useState(READY.fools), [stacks, setStacks] = useState(READY.stacks);
  const [record, setRecord] = useState(start), [choices, setChoices] = useState({}), [busy, setBusy] = useState(null), [fault, setFault] = useState(""), halt = useRef(false), turn = useRef(0);

  const url = useCallback((job, name) => api.image(`jobs/${job.id}/images/${name}`), [api.image]);
  const shown = useCallback((job, sheet, id, page, seen) => ({ ...sheet, id, state: job.state, image: url(job, sheet.fields.length ? seen : page), fields: sheet.fields.map(f => ({ ...f, from, image: f.image && url(job, f.image) })) }), [url, from]);
  const settle = async sheet => ({ ...sheet, image: await keep(sheet.image), fields: await Promise.all(sheet.fields.map(async f => ({ ...f, image: f.image && await keep(f.image) }))) });
  const log = useCallback(list => setRecord(r => list.reduce(withDecisions, r)), []);

  /* A PDF becomes one picture for each page. Pictures pass through as they are. */
  const unfold = useCallback(async files => {
    const out = [];
    for (const file of files) {
      if (file.type !== "application/pdf") { out.push(file); continue; }
      const body = new FormData(); body.append("file", file);
      const { pages } = await api.call("desk/pages", { method: "POST", body });
      pages.forEach((data, i) => out.push(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], `${file.name} page ${i + 1}`, { type: "image/png" })));
    }
    return out;
  }, [api.call]);

  /* One job at a time. `each` draws the job as it goes, `end` keeps the finished one. */
  const run = useCallback(async (kind, steps, carryOn = false) => {
    halt.current = false; setFault(""); setBusy({ kind, at: 1, of: steps.length });
    let at = 0;                                                                   // how many have ended, for the ones left when it is stopped
    try {
      for (let i = 0; i < steps.length && !halt.current; i++) {
        setBusy({ kind, at: i + 1, of: steps.length }); at = i + 1;
        const [begin, each, end, drop] = steps[i];
        let last;
        try { last = await api.follow(await begin(), job => { setBusy(b => ({ ...b, job })); each(job); }, () => halt.current); } catch (e) { drop?.(e.message); if (carryOn) continue; throw e; }
        if (last?.state === "done") await end(last); else { drop?.(last?.error); if (last && !carryOn) throw new Error(last.error || "The check was stopped. Run it again."); }
      }
      if (carryOn && halt.current) steps.slice(at).forEach(s => s[3]("The check was stopped before this page."));
    } catch (e) { setFault(e.message); }
    setBusy(null);
  }, [api.follow]);
  const put = set => item => set(all => (all.some(x => x.id === item.id) ? all.map(x => (x.id === item.id ? item : x)) : [item, ...all]));
  const out = set => id => set(all => all.filter(x => x.id !== id));

  const checkForms = useCallback((files, labels, onFirst) => run("form", files.map((file, i) => {
    const id = "mine-" + ++turn.current, body = new FormData(), sheet = j => ({ ...shown(j, j.sheet, id, "page", "seen"), mine: true });
    body.append("file", file); body.append("labels", labels);
    return [() => api.call("desk/form", { method: "POST", body }), j => { put(setSheets)(sheet(j)); if (i === 0) onFirst(id); },
      async j => { const s = await settle(sheet(j)); put(setSheets)(s); log([s]); }, () => out(setSheets)(id)];
  })), [run, shown, api.call, log]);

  /* Pages that Patram read on Kaggle, brought back as a file. The decisions in it are shown as they are. */
  const openResult = useCallback(async (file, onFirst) => {
    setFault("");
    try {
      if (file.size > MAX_FILE) throw new Error("That file is too big to be a Yathavat result.");
      const read = carried(await file.text(), FINAL.code).map(s => ({ ...s, id: "mine-" + ++turn.current }));
      setSheets(all => [...read, ...all]); log(read); onFirst(read[0].id);
    } catch (e) { setFault(e.message); }
  }, [log]);

  /* Many pages: each one is a job of its own, so other people can use Patram in between. A page that fails is marked, and the rest go on. */
  const checkStack = useCallback(async (picked, only, onFirst) => {
    halt.current = false; setFault(""); setBusy({ kind: "stack", at: 0, of: 0 });
    let files;
    try { files = await unfold(picked); } catch (e) { setFault(e.message); setBusy(null); return; }
    const over = files.length > MAX_STACK, id = "mine-" + ++turn.current;
    files = files.slice(0, MAX_STACK);
    const page = i => `${id}p${i}`, change = (i, f) => setStacks(all => all.map(s => (s.id === id ? { ...s, sheets: s.sheets.map((x, k) => (k === i ? f(x) : x)) } : s)));
    setStacks(all => [{ id, mine: true, name: files.length === 1 ? files[0].name : `${files.length} of your pages`, sheets: files.map((f, i) => ({ id: page(i), name: f.name, image: URL.createObjectURL(f), size: null, fields: [], mine: true, state: "waiting" })) }, ...all]);
    onFirst(id);
    await run("stack", files.map((file, i) => {
      const body = new FormData(), sheet = j => ({ ...shown(j, j.sheet, page(i), "page", "seen"), mine: true });
      body.append("file", file); if (only) body.append("only", "student_name");
      return [() => api.call("desk/form", { method: "POST", body }), j => change(i, () => sheet(j)), async j => { const s = await settle(sheet(j)); change(i, () => s); log([s]); },
        why => change(i, x => ({ ...x, fields: [], state: "failed", why: why || "The check was stopped." }))];
    }), true);
    if (over) setFault(`Only the first ${MAX_STACK} pages were checked.`);
  }, [run, unfold, shown, api.call, log]);

  /* Looks at a photo before Patram is used. Needs the server, but no GPU. */
  const checkPhoto = useCallback(file => { const body = new FormData(); body.append("file", file); return api.call("desk/photo", { method: "POST", body }); }, [api.call]);

  const compareDocs = useCallback((first, second, onFirst) => {
    const id = "mine-" + ++turn.current, body = new FormData();
    body.append("first", first); body.append("second", second);
    const item = j => ({ id, mine: true, rows: j.rows, alone: j.alone, state: j.state, sheets: j.sheets.map((s, i) => ({ ...shown(j, s, `${id}${"ab"[i]}`, "ab"[i] + "_page", "ab"[i] + "_seen"), mine: true })) });
    return run("compare", [[() => api.call("desk/compare", { method: "POST", body }), j => { put(setCompares)(item(j)); onFirst(id); },
      async j => { const c = item(j); c.sheets = await Promise.all(c.sheets.map(settle)); put(setCompares)(c); log(c.sheets); }, () => out(setCompares)(id)]]);
  }, [run, shown, api.call, log]);

  const fool = useCallback((ask, onFirst) => {
    const id = "mine-" + ++turn.current, item = j => ({ ...ask, id, mine: true, state: j.state, printed: j.printed, sheet: shown(j, j.sheet, id, "page", "seen") });
    return run("fool", [[() => api.call("desk/fool", { json: ask }), j => { put(setFools)(item(j)); onFirst(id); }, async j => { const t = item(j); t.sheet = await settle(t.sheet); put(setFools)(t); }, () => out(setFools)(id)]]);
  }, [run, shown, api.call]);

  const cases = useMemo(() => [...sheets, ...compares.flatMap(c => c.sheets), ...stacks.flatMap(s => s.sheets)].flatMap(s => s.fields.filter(f => f.record && ["review", "job_error"].includes(f.outcome)).map(f => ({ id: caseId(s, f), sheet: s, field: f }))), [sheets, compares, stacks]);
  /* A person can confirm, reject or ask for a new photo. There is no way to give a different value. */
  const choose = useCallback((id, choice, who) => {
    const about = record.entry[id];
    if (!about || !CHOICES[choice]) return;
    setRecord(r => ({ ...r, log: add(r.log, { type: "person", about, choice: CHOICES[choice], who: who.trim().slice(0, 40) || "Reviewer" }) }));
    setChoices(c => ({ ...c, [id]: { choice, who } }));
  }, [record.entry]);
  const clear = useCallback(() => {
    const mine = { sheets: sheets.filter(s => s.mine), compares: compares.filter(c => c.mine), stacks: stacks.filter(s => s.mine) };
    setSheets(mine.sheets); setCompares(mine.compares); setFools(f => f.filter(x => x.mine)); setStacks(mine.stacks); setChoices({});
    setRecord([...mine.sheets, ...mine.compares.flatMap(c => c.sheets), ...mine.stacks.flatMap(s => s.sheets)].reverse().reduce(withDecisions, EMPTY));
  }, [sheets, compares, stacks]);
  const stop = useCallback(() => { halt.current = true; }, []);
  return { sheets, stacks, checkStack, checkPhoto, compares, fools, cases, choices, log: record.log, entry: record.entry, busy, fault, setFault, checkForms, openResult, compareDocs, fool, choose, clear, stop, examples: record.log.some(e => ["example", "recorded"].includes(e.source)) };
}
