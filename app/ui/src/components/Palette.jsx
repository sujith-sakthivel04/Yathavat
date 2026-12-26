/* Quick proof palette: jump to a tab, a record or a view. A native modal dialog, so the page behind it can't be reached while it is open. */
import { useEffect, useRef, useState } from "react";
import { Fx } from "../lib.jsx";

export default function Palette({ open, onClose, items }) {
  const box = useRef(null), field = useRef(null), [find, setFind] = useState(""), [on, setOn] = useState(0);
  const found = items.filter(x => (x.group + " " + x.label).toLowerCase().includes(find.trim().toLowerCase()));
  useEffect(() => {
    const d = box.current;
    if (open && !d.open) { setFind(""); setOn(0); d.showModal(); field.current.focus(); }
    else if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => { box.current.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" }); }, [on, find]);
  const pick = x => { box.current.close(); onClose(); x.run(); };
  const key = e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && found.length) { e.preventDefault(); setOn(i => (i + step + found.length) % found.length); }
    else if (e.key === "Enter" && e.target === field.current && found[on]) { e.preventDefault(); pick(found[on]); }
    else if (e.key === "Tab") {
      const all = [...box.current.querySelectorAll("input,button")], to = all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1);
      if (to < 0 || to >= all.length) { e.preventDefault(); all[(to + all.length) % all.length].focus(); }
    }
  };
  return (
    <dialog ref={box} className="b-palette" aria-label="Quick proof palette" onKeyDown={key} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === box.current) onClose(); }}>
      <div>
        <input ref={field} type="text" value={find} placeholder="Jump to a tab, record or view" aria-label="Jump to" onChange={e => { setFind(e.target.value); setOn(0); }} />
        <ul>{found.map((x, i) => <li key={x.group + x.label}><button aria-current={i === on ? "true" : undefined} onClick={() => pick(x)} onFocus={() => setOn(i)}><Fx /><small>{x.group}</small><span>{x.label}</span></button></li>)}
          {!found.length && <li className="u-dim">Nothing matches.</li>}</ul>
        <p>↑↓ move · Enter open · Esc close</p>
      </div>
    </dialog>
  );
}
