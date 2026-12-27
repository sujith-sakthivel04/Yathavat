import { m, useReducedMotion } from "framer-motion";
import { memo, useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FINAL, PILOT, diff } from "../data/cases.js";
import { Fx, VERDICT, seen } from "../lib.jsx";
import { reveal } from "./reveal.js";
import Savings from "./Savings.jsx";
import Switches from "./Switches.jsx";
import Typos from "./Typos.jsx";

const SEEDS = (PILOT.pages || []).map(p => { const d = diff(p.source, p.copy); return { id: p.id, by: "Yathavat", source: p.source, copy: p.copy, verdict: p.outcome, confusable: d.confusable, mismatch: d.mismatch }; });
const clip = t => { const all = [...t.split("\n")[0]]; return all.length > 40 || t.includes("\n") ? all.slice(0, 40).join("") + "…" : t; };
/* Every chart colour is a theme variable, so a chart changes with the theme without being redrawn. */
const TIP = { contentStyle: { background: "var(--raised-bg)", border: "1px solid var(--rule-strong)", borderRadius: 6, fontSize: 13 }, itemStyle: { color: "var(--ink-primary)" }, labelStyle: { color: "var(--ink-secondary)" }, cursor: { fill: "var(--wipe)" } };
const AXIS = { stroke: "var(--ink-muted)", tick: { fill: "var(--ink-secondary)", fontSize: 12 }, tickLine: false };

/* Charts are drawn without their own animation, which would move SVG shapes. The plate fades in instead. */
const Chart = ({ open, still, children }) => <div className="u-well u-chart"><Fx />{open && <m.div initial={still ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><ResponsiveContainer width="100%" height={220}>{children}</ResponsiveContainer></m.div>}</div>;

const tone = n => (n ? "mismatch" : "exact");
const Systems = ({ rows }) => <div className="u-scroll u-well" tabIndex={0}><table><thead><tr><th>System</th><th>Wrong and accepted</th><th>Per 1,000, 95% range</th><th>Printed values accepted</th><th>Correct answers held</th><th>Seconds per field</th></tr></thead>
  <tbody>{rows.map(s => <tr key={s.name} className={s.ours ? "ours" : ""}><td data-label="System"><Fx />{s.name}</td><td data-label="Wrong and accepted" className={tone(s.wrong)}>{s.wrong}</td><td data-label="Per 1,000, 95% range">{s.low} to {s.high}</td><td data-label="Printed values accepted">{s.accepted}%</td><td data-label="Correct answers held">{s.held}</td><td data-label="Seconds per field">{s.seconds}</td></tr>)}</tbody></table></div>;

const SHORT = { "Send to person": "To person", "Return nothing": "Nothing" };        // the full words collide on a phone
const SIGNAL = { accept: "var(--accent-exact)", review: "var(--accent-confusable)", abstain: "var(--neutral)" };

export default memo(function ResultsView({ ledger, view, open }) {
  const still = useReducedMotion();
  const kinds = Object.keys(VERDICT), all = useMemo(() => [...ledger, ...SEEDS], [ledger]), count = (k, by) => all.filter(x => x.verdict === k && (!by || x.by === by)).length;
  const { names } = FINAL;
  const bars = kinds.map(k => ({ key: k, name: VERDICT[k], Recorded: count(k, "Yathavat"), Yours: count(k, "You") }));
  const slices = [{ name: "Patram changed the name", value: names.wrong, fill: "var(--accent-primary)" }, { name: "Name not changed", value: names.total - names.wrong, fill: "var(--accent-exact)" }];
  return (
    <>
      <section className="u-plate" id="scores"><header><h2>Final scores: wrong values accepted</h2><span className="u-lab">Patram 1.5, {PILOT.model}</span></header>
        <p className="u-dim">The checker was frozen as {FINAL.code} before Patram read any of these pages. Each page was scored once. Run started on {FINAL.run}.</p>
        <div className="u-scroll u-well" tabIndex={0}><table><thead><tr><th>Test</th><th>Patram told to copy exactly</th><th>OCR reader alone</th><th>Yathavat</th><th>Yathavat accepted</th></tr></thead>
          <tbody>{FINAL.sets.map(s => <tr key={s.name}><td data-label="Test"><Fx /><span>{s.name}<small className="u-about">{s.about}</small></span></td><td data-label="Patram told to copy exactly" className={tone(s.patram)}>{s.patram}</td><td data-label="OCR reader alone" className={tone(s.ocr)}>{s.ocr}</td><td data-label="Yathavat" className={tone(s.ours)}><b>{s.ours}</b></td><td data-label="Yathavat accepted">{s.accepted}%</td></tr>)}</tbody></table></div>
        <p className="u-dim">Zero wrong is not proof of zero errors. The true rate could still be up to {FINAL.sets.filter(s => s.upper).map(s => `${s.upper}% on the ${s.name.replace(/^\d+ /, "")}`).join(", ").replace(/, (?=[^,]*$)/, " and ")}. The rest went to a person or came back empty.</p>
        <p className="u-dim">Where it falls short: on the misspelled words, Patram and the OCR reader both read {FINAL.sets.at(-1).ours} words as the correct spelling, so those got through. On the final pages the OCR reader alone also made no mistakes and accepted a little more. Using two readers paid off on the photos and the misspelled words.</p>
      </section>
      <Switches />
      <Typos open={open} />
      <Savings />
      <section className="u-plate"><header><h2>Every system on the {FINAL.sets[0].name}</h2><span className="u-lab">Final run</span></header><Systems rows={FINAL.systems} />
        <p className="u-dim">Yathavat accepts a value only when Patram and the OCR reader agree at the spot found from its label, and no alarm goes off. Hide and ask was tested too. It held back many correct values, so it doesn’t decide. Most values sent to a person were on blurred or photo-like pages where the label couldn’t be found.</p>
        <details className="u-more"><summary>Development scores, {PILOT.title}</summary><p className="u-dim">{PILOT.note} Run on {PILOT.run}.</p><Systems rows={PILOT.systems} /></details>
      </section>
      <div className="u-three u-counts">{kinds.map(k => <section className={"u-plate u-count " + k} key={k}><Fx /><span className="u-lab">{VERDICT[k]}</span><b>{count(k)}</b><span className="u-lab">{count(k, "Yathavat")} recorded, {count(k, "You")} yours</span></section>)}</div>
      <m.div className="u-half u-charts" {...reveal(still)}>
        <section className="u-plate"><header><h2>Verdicts</h2><span className="u-lab">Recorded and yours</span></header>
          <Chart open={open} still={still}><BarChart data={bars} margin={{ top: 20, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid stroke="var(--rule-hairline)" vertical={false} /><XAxis dataKey="name" {...AXIS} interval={0} tickFormatter={n => (window.innerWidth < 500 ? SHORT[n] || n : n)} /><YAxis allowDecimals={false} {...AXIS} /><Tooltip {...TIP} />
            {[["Recorded", "rec", 1], ["Yours", "yours", .35]].map(([key, short, solid]) => <Bar key={key} dataKey={key} isAnimationActive={false}>
              {bars.map(x => <Cell key={x.key} fill={SIGNAL[x.key]} fillOpacity={solid} stroke={SIGNAL[x.key]} strokeWidth={1.5} />)}
              <LabelList dataKey={key} position="top" fill="var(--ink-primary)" fontSize={12} formatter={v => `${v} ${short}`} /></Bar>)}
          </BarChart></Chart>
          <p className="u-keys u-lab"><span><i />Solid bar (rec): recorded by Yathavat</span><span><i className="open" />Outlined bar: yours</span></p>
        </section>
        <section className="u-plate"><header><h2>Patram alone, {names.total} names</h2><span className="u-from">Recorded, real Patram 1.5</span></header>
          <Chart open={open} still={still}><PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88} stroke="var(--well-bg)" isAnimationActive={false}>{slices.map(s => <Cell key={s.name} fill={s.fill} />)}</Pie>
            <Tooltip {...TIP} /><Legend formatter={name => <span style={{ color: "var(--ink-secondary)" }}>{name}</span>} />
          </PieChart></Chart>
          <dl className="u-spec"><dt>Patram alone</dt><dd className="mismatch">{names.wrong} of {names.total} names wrong, no warning</dd><dt>With Yathavat</dt><dd className="exact">{names.missed} wrong names accepted</dd><dt>Price paid</dt><dd>{names.held} names sent to a person, {names.heldCorrect} of them already right</dd></dl>
          <p className="u-dim">The {names.total} name pages of the final run.</p>
        </section>
      </m.div>
      <m.section className="u-plate" {...reveal(still)}><header><h2>Spelling risk map</h2></header>
        <div className="u-risk">{PILOT.risk.map(r => <div key={r.name}><span>{r.name} <small className="u-val">{r.example}</small></span>
          <svg viewBox={`0 0 ${Math.max(...PILOT.risk.map(x => x.pages)) * 10} 14`} preserveAspectRatio="none" aria-hidden="true"><path d={Array.from({ length: r.pages - r.changed }, (_, i) => `M${(i + r.changed) * 10 + 4} 1V13`).join("")} className="exact" /><path d={Array.from({ length: r.changed }, (_, i) => `M${i * 10 + 4} 1V13`).join("")} className="mismatch" /></svg><b>{r.changed} of {r.pages}</b></div>)}</div>
        <p className="u-dim">Development data, not a final result. One tick is one name page. Pilot and practice runs together. Terracotta means Patram changed the name. These counts are too small to rank the patterns.</p></m.section>
      <section className="u-plate"><header><h2>Verdict ledger</h2><span className="u-lab">{all.length} entries</span></header>
        <div className="u-scroll u-well" tabIndex={0}><table><thead><tr><th>By</th><th>Source</th><th>AI copy</th><th>Conf.</th><th>Mism.</th><th>Verdict</th></tr></thead>
          <tbody>{all.map((x, i) => <m.tr key={x.by + x.id} {...reveal(still, i)}><td data-label="By"><Fx />{x.by}</td><td data-label="Source" className="u-val">{x.source ? seen(clip(x.source), view) : "(blank)"}</td><td data-label="AI copy" className="u-val">{x.copy ? seen(clip(x.copy), view) : "(blank)"}</td><td data-label="Confusable">{x.confusable}</td><td data-label="Mismatch">{x.mismatch}</td><td data-label="Verdict" className={x.verdict}>{VERDICT[x.verdict]}</td></m.tr>)}</tbody></table></div></section>
    </>
  );
});
