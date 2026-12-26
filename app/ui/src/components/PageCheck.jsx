import { memo, useMemo } from "react";
import { Fx, Runs, SAID, hex, pad } from "../lib.jsx";
import { Grade, Lens, Waveform } from "./GlyphLens.jsx";

export default memo(function PageCheck({ text, setText, d, sel, onPick, live, view, verdict, marks }) {
  const faults = useMemo(() => d.cols.map((c, i) => [c, i]).filter(([c]) => c.s !== "exact"), [d]);
  const area = (k, name) => <label className="b-input"><span className="b-inputHead"><b>{name}</b><span>{(k === "source" ? d.codepoints : d.copied)} codepoints</span></span>
    <textarea className="b-paper u-val" rows={8} maxLength={20000} spellCheck={false} value={text[k]} onChange={e => setText(t => ({ ...t, [k]: e.target.value }))} /></label>;
  return (
    <div className="b-page">
      <div className="b-pageMain">
        <div className="u-half u-inputs">{area("source", "Source")}{area("copy", "AI copy")}</div>
        <section className="u-plate" aria-label="AI copy, compared"><header><h2>AI copy, compared</h2><span className="u-lab">Faults {faults.length}</span></header>
          <Waveform d={d} sel={sel} onPick={onPick} />
          <div className="b-paper u-text u-val"><Fx />{d.cols.length ? <Runs d={d} side="b" sel={sel} onPick={onPick} view={view} marks={marks} /> : "Paste both texts above."}</div></section>
        {live}
      </div>
      <aside className="b-side" aria-label="Inspection">
        <section className="b-lens" aria-label="Glyph lens"><Fx /><header><h3>Glyph lens</h3><Grade c={d.cols[sel]} /></header><Lens c={d.cols[sel]} /></section>
        {verdict}
        <section className="b-faults" aria-label="Faults"><h3>Faults</h3>
          <div className="u-list">{faults.length ? faults.slice(0, 200).map(([c, i]) => (
            <button key={i} aria-pressed={i === sel} onClick={() => onPick(i)}><Fx /><b>{pad(c.at)}</b><span>{c.a ? hex(c.a) : "none"} to {c.b ? hex(c.b) : "none"}</span><span className={c.s}>{!c.a ? "Added" : !c.b ? "Dropped" : SAID[c.s]}</span></button>)) : <p className="u-dim">No faults. Every codepoint matches.</p>}
            {faults.length > 200 && <p className="u-dim">Showing the first 200 of {faults.length}.</p>}</div></section>
      </aside>
    </div>
  );
});
