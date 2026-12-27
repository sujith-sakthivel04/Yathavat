import assert from "node:assert";
import { carried } from "./src/desk/carried.js";

/* A result as the notebook saves it, then the ways a file can be wrong. */
const picture = "data:image/jpeg;base64,/9j/4AAQ", code = "a361d93eeefe";
const record = { type: "decision", page: "ab", document: "form.jpg", field: "student_name", label: null, outcome: "accept", value: "Rakhit", reasons: [], warnings: [], code, model: "m", readings: { patram: "Rakhit", ocr: "Rakhit", second: null }, box: [1, 2, 3, 4], source: "notebook" };
const good = () => structuredClone({ yathavat: 1, code, sheets: [{ name: "form.jpg", size: [10, 10], photo: [], warnings: [], image: picture, fields: [{ key: "student_name", name: "Student name", label: null, outcome: "accept", value: "Rakhit", answer: "Rakhit", reasons: [], warnings: [], checks: [], box: [1, 2, 3, 4], near: null, image: picture, grid: null, doubt: null, doubt_text: null, record }] }] });
const open = change => { const d = good(); change?.(d, d.sheets[0], d.sheets[0].fields[0]); return carried(JSON.stringify(d), code); };

const [sheet] = open();
assert.equal(sheet.fields[0].from, "notebook"); assert.equal(sheet.fields[0].record.source, "notebook"); assert(sheet.mine);
assert.equal(open((d, s, f) => { f.record.source = "live"; f.record.seal = "x"; })[0].fields[0].record.source, "notebook");      // it can't claim to be live
assert.equal(open((d, s, f) => { f.record.seal = "x"; })[0].fields[0].record.seal, undefined);
for (const raw of ["", "[]", "null", "5", "{}", "not json"]) assert.throws(() => carried(raw, code));
assert.throws(() => open(d => { d.code = "other"; }), /different version/); assert.throws(() => open(d => { d.sheets = []; }), /no pages/);
for (const change of [(d, s) => { s.image = "https://example.com/x.jpg"; }, (d, s) => { s.image = "data:image/svg+xml;base64,AA"; }, (d, s, f) => { f.value = "Rakshit"; }, (d, s, f) => { f.outcome = "review"; }, (d, s, f) => { f.answer = "Rakshit"; }, (d, s, f) => { f.checks = [{ name: {}, ok: true, text: "" }]; },
  (d, s, f) => { f.box = ["1", 2, 3, 4]; }, (d, s, f) => { f.record.code = "x"; }, (d, s, f) => { delete f.record; }, d => { d.sheets = Array(21).fill(d.sheets[0]); }]) assert.throws(() => open(change), /damaged/, String(change));
