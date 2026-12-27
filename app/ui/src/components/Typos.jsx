/* Every one-character change to an accepted answer, and what the frozen checker would do with it. tools/every_typo.py in the repository works it out. */
import { memo, useState } from "react";
import DATA from "../data/typos.json";
import { Fx } from "../lib.jsx";

const { chars: CHARS, maps: MAPS, count: { letters: L, marks: M } } = DATA, N = CHARS.length, C = 12, LEFT = 18;
const KIND = { o: ["held", "Held. The OCR reader saw something else."], a: ["alarm", "Held. The two readings match loosely, but an alarm goes off."], x: ["extra", "The frozen checker lets this through. The extra check in our app and notebook holds it."], P: ["through", "Gets through. The checker doesn’t notice this one."], "=": ["same", "This is the printed character, so nothing changes."] };
const WHY = "Gets through. A capital I and a small l look the same in print, so neither reader could tell.";
const n = x => x.toLocaleString("en-US"), MARK = { " ": "a space", ".": "a dot", ",": "a comma", "-": "a hyphen", "/": "a slash", "'": "an apostrophe" }, name = c => (MARK[c] ? MARK[c] : /[A-Z]/.test(c) ? `capital ${c}` : /[a-z]/.test(c) ? `small ${c}` : c), first = t => t[0].toUpperCase() + t.slice(1);
const cells = (rows, k) => rows.map((r, y) => [...r].map((c, x) => (c === k ? `M${LEFT + x * C + 1} ${y * C + 1}h10v10h-10z` : "")).join(""));

export default memo(function Typos({ open }) {
  const [which, setWhich] = useState(0), [spot, setSpot] = useState([1, CHARS.indexOf("I")]), { printed, rows } = MAPS[which], [y, x] = spot;
  const kind = rows[y][x], typo = kind === "=" ? printed[y] : CHARS[x], wide = LEFT + N * C, tall = rows.length * C;
  const at = e => { const b = e.currentTarget.getBoundingClientRect(), px = Math.floor(((e.clientX - b.left) / b.width * wide - LEFT) / C), py = Math.floor((e.clientY - b.top) / b.height * rows.length); if (px >= 0 && px < N && py >= 0 && py < rows.length) setSpot([py, px]); };
  const keys = e => { const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); setSpot([Math.min(rows.length - 1, Math.max(0, y + d[0])), Math.min(N - 1, Math.max(0, x + d[1]))]); };
  const pick = i => { setWhich(i); setSpot([1, CHARS.indexOf("I")]); };
  return (
    <section className="u-plate" id="typos" aria-label="Every possible typo"><header><h2>Every possible typo</h2><span className="u-lab">Planted by us, practice pages</span></header>
      <p className="u-dim">We took {DATA.answers} accepted answers and planted every one-character mistake in each. <b>{n(L.tried)} of them had a wrong letter or digit, and {L.checker} got through.</b> Both swap a small l for a capital I, which look the same in print.</p>
      <div className="t-pick" role="group" aria-label="Printed value">{MAPS.map((m, i) => <button key={m.printed} className="u-key small" aria-pressed={i === which} onClick={() => pick(i)}><Fx />{m.printed}</button>)}</div>
      <div className="t-map u-well">
        <svg key={which + (open ? "on" : "")} viewBox={`0 0 ${wide} ${tall}`} tabIndex={0} role="application" aria-label={`Map of changes to ${printed}. Use the arrow keys.`} onPointerMove={at} onPointerDown={at} onKeyDown={keys}>
          {rows.map((_, r) => <g key={r} style={{ animationDelay: r * 55 + "ms" }}>{Object.entries(KIND).map(([k, [cls]]) => <path key={k} className={cls} d={cells(rows, k)[r]} />)}<text x={6} y={r * C + 9.5}>{printed[r] === " " ? "␣" : printed[r]}</text></g>)}
          <rect x={LEFT + x * C - .5} y={y * C - .5} width={C + 1} height={C + 1} rx="2" />
        </svg>
        <p className="t-axis" aria-hidden="true"><span>A to Z</span><span>a to z</span><span>0 to 9</span><span>marks</span></p>
      </div>
      <div className="t-says" role="status"><p className="u-val">{[...printed].map((c, i) => (i === y ? <mark key={i} className={KIND[kind][0]}>{typo === " " ? "␣" : typo}</mark> : c))}</p>
        <p>{kind === "=" ? "" : `${first(name(printed[y]).replace(/^an? /, "the "))} becomes ${name(typo)}. `}{kind === "P" && /[a-z]/i.test(typo) ? WHY : KIND[kind][1]}</p></div>
      <p className="t-keys u-lab"><span><i className="held" />Readers disagree</span><span><i className="alarm" />An alarm holds it</span><span><i className="extra" />Only the extra check holds it</span><span><i className="through" />Gets through</span><span><i className="same" />As printed</span></p>
      <p className="u-dim">The checker compares letters and digits, not spaces and marks. It let {n(M.checker)} of {n(M.tried)} stray spaces and marks through. The extra check, added after the scored runs, brings that to {n(M.extra)}, all of them a space or a dot. This is not a score: it uses the OCR reader’s recorded readings, which were right on these pages. If both readers make the same mistake, it can still get through.</p>
    </section>
  );
});
