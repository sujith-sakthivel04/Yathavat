import { proofSheet } from "./src/desk/proofSheet.js";
import "./carried.test.js";
import assert from "node:assert";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { grey, hint, look } from "./src/desk/camera.js";
import { csv, rows, xlsx } from "./src/desk/export.js";
import { add, head, sha256, tampered, toText, verify } from "./src/desk/record.js";
import { plainReason, voice } from "./src/desk/words.js";

for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 5000]) { const t = "aयé😀".repeat(n).slice(0, n); if (t.isWellFormed()) assert.equal(sha256(t), createHash("sha256").update(t).digest("hex"), `length ${n}`); }

const decision = (value, outcome, extra = {}) => ({ type: "decision", page: "ab", document: "A \"form\", 1\u2028.png", field: "नाम", label: null, outcome, value, reasons: outcome === "review" ? ["the OCR reader saw 'Rakhit'"] : [], warnings: [], code: "x", model: "y", readings: { patram: value ?? "Rakshit", ocr: "Rakhit", second: null }, box: [1, 2, 3, 4], source: "standin", ...extra });
let log = [];
for (const e of [decision("007", "accept"), decision("=1+1", "accept"), decision(null, "review")]) log = add(log, e);
const before = toText(log);
log = add(log, { type: "person", about: 3, choice: "rejected", who: "आशा 😀" });
log = add(log, { type: "person", about: 3, choice: "confirmed", who: "Asha" });
const text = toText(log);
assert(text.startsWith(before) && verify(text).ok && verify(text, head(log)).ok && verify(text.replace(/\n/g, "\r\n")).ok);        // Notepad may change the line endings
assert(!verify(before, head(log)).ok && verify(before).ok);
const cut = text.split("\n");
assert.equal(verify([cut[0], ...cut.slice(2)].join("\n")).at, 2); assert.equal(verify([cut[1], cut[0], ...cut.slice(2)].join("\n")).at, 1);
for (const junk of ["", "null\n", "5\n", "[]\n", "{}\n", "x"]) assert(!verify(junk).ok);
for (let i = 0; i < text.length; i += 7) { const c = text[i] === "z" ? "y" : "z"; assert(!verify(text.slice(0, i) + c + text.slice(i + 1)).ok, `a change at ${i} was missed`); }
const bad = tampered(log);
assert(bad.number === 2 && !verify(bad.text).ok && verify(bad.text).at === 2 && verify(toText(log)).ok);

const table = rows(log, f => f);
assert.deepEqual(table.map(r => r[2]), ["007", "=1+1", "Rakshit"]);
assert.deepEqual(rows(log.slice(0, 4)).map(r => [r[2], r[3], r[4]])[2], ["", "Rejected by a person", "The OCR reader saw “Rakhit”"]);

assert.equal(plainReason("the OCR reader saw \"D'Souza\""), "The OCR reader saw “D'Souza”");
assert.equal(plainReason("location ambiguous: 2 matching labels"), "This label is printed more than once, so the right value is unclear");
assert.equal(voice("Letter 4: Patram wrote “s”.", "example"), "Letter 4: the AI wrote “s”.");
assert.equal(voice("Patram found no value", "recorded"), "Patram found no value");

/* The camera hints, on a small drawn "page": black strokes on paper, then blurred, dark, empty and moving. */
const W = 60, draw = (paper, ink, soft = 0, shift = 0) => Float32Array.from({ length: W * 40 }, (_, i) => { const d = Math.abs((i % W + shift) % 30 - 15); return ink + (paper - ink) * (soft ? Math.min(1, d / soft) : d > 1 ? 1 : 0); });
const says = (now, before) => hint(look(now, W, before));
assert(says(draw(230, 20), draw(230, 20))[1]); assert.match(says(draw(60, 10))[0], /dark/); assert.match(says(draw(230, 230))[0], /Point/);
assert.match(says(draw(230, 20), draw(230, 20, 0, 3))[0], /^Hold still/); assert.match(says(draw(230, 20, 8))[0], /blurry/);
assert.equal(grey(new Uint8ClampedArray([255, 255, 255, 255]))[0].toFixed(0), "255");

const to = process.argv[2];
if (to) { writeFileSync(to + "/record.jsonl", text); writeFileSync(to + "/tampered.jsonl", bad.text); writeFileSync(to + "/head.txt", head(log)); writeFileSync(to + "/values.csv", csv(table)); writeFileSync(to + "/values.xlsx", xlsx(table)); }

/* The proof sheet: nothing typed on a page may turn into code, a held value never shows an answer, and only pictures are let in. */
const nasty = '<img src=x onerror=alert(1)>"', sheet1 = { name: nasty, size: [100, 100], warnings: [nasty], fields: [
  { key: "a", name: nasty, from: "recorded", outcome: "accept", value: nasty, reasons: [], box: [1, 1, 9, 9] },
  { key: "b", name: "Name", from: "live", outcome: "review", answer: "Rakshit", value: null, reasons: ["different"], near: ['1"><script>', 1, 9, 9] },
  { key: "c", name: "Date", from: "live", outcome: "abstain", value: null, reasons: [] }] };
const page1 = proofSheet(sheet1, { page: 'data:image/png;base64,AA=="><script>', a: "data:image/webp;base64,AAAA", b: "javascript:1" }, { a: { number: 1, hash: "ab".repeat(32) } }, "code", "today");
assert(!/<script|<img src=x|javascript:/.test(page1) && page1.includes("data:image/webp;base64,AAAA") && page1.includes("abababab"));
assert(!page1.includes("Rakshit") && page1.includes("(held for a person)") && page1.includes("(nothing printed)"));
