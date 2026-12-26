import assert from "node:assert";
import { diff, skeleton } from "./src/data/cases.js";
import { unicodeName } from "./src/data/names.js";
import { isExactCopy } from "./src/data/exact.js";
import { pieces, trailingSpaces } from "./src/data/reveal.js";
import { proofSlip } from "./src/data/slip.js";
import { byStandin } from "./src/data/standin.js";
import { fieldAt } from "./src/utils/pointerField.js";
import { reach } from "./src/utils/theme.js";
import { clearance, makePieces } from "./src/components/PressDriftCanvas.jsx";
import { LOGO } from "./src/components/marks.jsx";
import { readFileSync } from "node:fs";

const off = (a, b) => diff(a, b).cols.filter(c => c.s !== "exact").map(c => `${c.at}/${c.bt} ${c.a}>${c.b} ${c.s}`);
assert.deepEqual(off("Sanjay", "S\u0430njay"), ["1/1 a>\u0430 confusable"]);
assert.deepEqual(off("मीना कुमारी", "मीना कुमार"), ["10/10 ी> mismatch"]);
assert.deepEqual(off("48210", "48120"), ["2/2 2>1 mismatch", "3/3 1>2 mismatch"]);
assert.deepEqual(off("Rakhit", "Rakshit"), ["3/3 >s mismatch"]);
assert.deepEqual(off("2.50", "2.00"), ["2/2 5>0 mismatch"]);
assert.deepEqual(off("000", "500"), ["0/0 0>5 mismatch"]);
assert.deepEqual(off("INV-20", "INV-2O"), ["5/5 0>O confusable"]);
assert(diff("caf\u00e9", "cafe\u0301").mismatch === 0 && diff("caf\u00e9", "cafe\u0301").confusable === 2);
assert.equal(skeleton("S\u0430nj\u0430y 0O"), "Sanjay oo");

assert.deepEqual(["a", "\u0430", "\u0940", "\n", "\u200b", "\u{10FFFF}"].map(unicodeName), ["LATIN SMALL LETTER A", "CYRILLIC SMALL LETTER A", "DEVANAGARI VOWEL SIGN II", "LINE FEED", "ZERO WIDTH SPACE", null]);

const accepts = (a, b) => isExactCopy(diff(a, b));
assert(accepts("R. Sujith Nair", "R. Sujith Nair") && accepts("मीना कुमारी", "मीना कुमारी"));
for (const [a, b, why] of [["Sanjay", "S\u0430njay", "Cyrillic look-alike"], ["INV-20", "INV-2O", "0 and O"], ["मीना कुमारी", "मीना कुमार", "dropped matra"], ["Rakhit", "Rakshit", "insertion"],
  ["Sunitha", "Sunita", "deletion"], ["caf\u00e9", "cafe\u0301", "normalisation"], ["Asha Rao", "Asha\u00a0Rao", "no-break space"], ["Asha", "As\u200bha", "zero-width space"],
  ["Asha", "Asha ", "trailing space"], ["", "", "nothing on either side"], ["Asha Rao", "", "failed or empty read"], ["", "Asha", "made-up value"]]) assert(!accepts(a, b), `accepted: ${why}`);

const letters = [..."abcअी0O \n\u{1F600}"], word = n => Array.from({ length: n }, () => letters[Math.random() * letters.length | 0]);
for (let t = 0; t < 4000; t++) {
  const a = word(Math.random() * 14 | 0), b = [...a];
  for (let i = 0; i < 3; i++) if (Math.random() < .6) b.splice(Math.random() * (b.length + 1) | 0, Math.random() * 2 | 0, ...word(Math.random() * 2 | 0));
  const d = diff(a.join(""), b.join(""));
  assert.equal(d.cols.map(c => c.a).join(""), a.join("")); assert.equal(d.cols.map(c => c.b).join(""), b.join(""));
  assert(d.cols.every(c => (c.a === c.b) === (c.s === "exact"))); assert.equal(d.exact + d.confusable + d.mismatch, d.cols.length);
}
assert.deepEqual(pieces("a\u200cb\u00a0c d ", o => o === 7).map(x => x.t), ["a", "[ZWNJ]", "b", "[NBSP]", "c d", "[SP]"]);
assert.deepEqual(pieces("\u0915\u0940\u200d").map(x => x.t), ["\u0915", "[U+0940]", "[ZWJ]"]);
assert.deepEqual([...trailingSpaces("a  \nb c ")], [7, 2, 1]);
const slip = proofSlip({ provenance: "Demo", source: "Sanjay", copy: "S\u0430njay", d: diff("Sanjay", "S\u0430njay"), verdict: "Send to person" });
assert(slip.includes("source 001 U+0061 LATIN SMALL LETTER A  ->  copy 001 U+0430 CYRILLIC SMALL LETTER A  [confusable]") && slip.includes("Verdict: Send to person"));
assert(proofSlip({ provenance: "Demo", source: "", copy: "", d: diff("", "") }).includes("(blank)"));
assert(proofSlip({ provenance: "Demo", source: "Rakhit", copy: "Rakshit", d: diff("Rakhit", "Rakshit") }).includes("source: nothing  ->  copy 003 U+0073"));

assert.equal(byStandin("Patram found no value, but something is printed there"), "Stand-in model returned no value, but something is printed there");
assert.equal(byStandin("Patram failed twice, so the test stopped."), "The stand-in failed twice, so the test stopped.");
assert.equal(byStandin("Can’t reach the Patram server. Try again."), "Can’t reach the stand-in server. Try again.");

const card = { left: 10, top: 20, width: 100, height: 50 };
assert.deepEqual(fieldAt(card, 60, 45), { mx: 50, my: 25, px: 0, py: 0 });
assert.deepEqual(fieldAt(card, 500, 0), { mx: 490, my: -20, px: 1, py: -1 });
assert.deepEqual(fieldAt({ left: 0, top: 0, width: 0, height: 0 }, 5, 5), { mx: 5, my: 5, px: 0, py: 0 });
assert.equal(reach(0, 0, 300, 400), 500);       // the theme circle has to reach the far corner from wherever it starts
assert.equal(reach(300, 0, 300, 400), 500);
assert.equal(reach(150, 200, 300, 400), 250);
// the tab icon draws the same shapes as the header mark
const favicon = readFileSync("../static/favicon.svg", "utf8");
assert.ok([LOGO.frame, LOGO.jaws, LOGO.point, ...LOGO.ticks].every(d => favicon.includes(`d="${d}"`)), "favicon.svg and the header mark differ");
// the drifting type: how far a point is from words, and what a full or a phone-sized case holds
assert.equal(clearance(5, 5, [[0, 0, 10, 10]]), 0);
assert.equal(clearance(13, 14, [[0, 0, 10, 10], [200, 200, 210, 210]]), 5);
assert.equal(clearance(0, 0, []), Infinity);
for (const n of [44, 23]) {
  const pieces = makePieces(n), text = pieces.map(p => p.text);
  assert.equal(pieces.length, n);
  assert.ok([..."यथवरसaаeеoо0O", "ा", "ि", "U+0915", "U+0430", "ZWNJ", "cross", "topLeft", "bottomRight", "dot", "dash"].every(x => text.includes(x)), `${n} pieces miss some type`);
  assert.ok(pieces.every(p => p.depth >= .35 && p.depth <= 1 && p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1 && (p.kind !== "tag" || p.size >= 11.5)));
}

let t = performance.now(); diff("Asha Rao 10,250.50\n".repeat(1050), "Asha Rao 10,250.00\n".repeat(1050)); const many = performance.now() - t;
t = performance.now(); diff("abcdefgh".repeat(2500), "hgfedcba".repeat(2500)); console.log(`20,000 characters: ${Math.round(many)} ms, worst case ${Math.round(performance.now() - t)} ms`);
