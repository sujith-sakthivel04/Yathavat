/* What the final run would mean for an office. The acceptance rate is measured. The two numbers on the sliders are the visitor's own guess. */
import { useState } from "react";
import { FINAL } from "../data/cases.js";

const hours = s => { const h = s / 3600; return h < 1 ? `${Math.round(s / 60)} min` : `${h.toFixed(h < 10 ? 1 : 0)} hours`; };
const Slide = ({ name, value, set, ...range }) => <label className="b-input u-slide"><span className="u-lab">{name} <b>{value.toLocaleString("en-US")}</b></span><input type="range" value={value} onChange={e => set(Number(e.target.value))} {...range} /></label>;

export default function Savings() {
  const [values, setValues] = useState(1000), [each, setEach] = useState(15), [final] = FINAL.sets;
  const held = Math.round(values * (100 - final.accepted) / 100);
  return (
    <section className="u-plate"><header><h2>What this could save an office</h2><span className="u-lab">Final run rate, your numbers</span></header>
      <div className="u-half"><Slide name="Printed values to check in a day" value={values} set={setValues} min={100} max={10000} step={100} /><Slide name="Seconds a person needs for each" value={each} set={setEach} min={5} max={60} step={5} /></div>
      <div className="u-half u-counts"><section className="u-plate u-count"><span className="u-lab">A person checks every value</span><b>{hours(values * each)}</b><span className="u-lab">{values.toLocaleString("en-US")} values</span></section>
        <section className="u-plate u-count accept"><span className="u-lab">A person checks what Yathavat holds</span><b>{hours(held * each)}</b><span className="u-lab">{held.toLocaleString("en-US")} values</span></section></div>
      <p className="u-dim">An estimate, not a measurement. It uses the {final.accepted}% of printed values accepted on our {final.name}, which were fictional forms. Your pages will differ. No wrong value was accepted there, but the true rate could still be up to {final.upper}%.</p>
    </section>
  );
}
