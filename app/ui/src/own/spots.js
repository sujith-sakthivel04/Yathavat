/* The places on a page that a person can point at: each value, with the label printed beside it. */
import { after, trim } from "./geometry.js";

/* The labels the checker knows, for forms that print "Name of Student Asha Rao" with no colon between. */
const KNOWN = ["name of the student", "name of student", "student full name", "student name", "students name", "candidate name", "name of candidate", "applicant name", "name of applicant", "date of birth", "birth date", "dob", "registration number", "registration no", "reg no", "parent name", "name of parent", "name of guardian", "father name", "fathers name", "mother name", "mothers name", "guardian name", "date of issue", "issue date", "roll no", "address", "class"];
function known(text) {
  for (const k of KNOWN) { let i = 0, n = 0; for (; i < text.length && n < k.length; i++) { const c = text[i].toLowerCase(); if (c === k[n] || (c === " " && k[n] !== " ") || /['.\u2019]/.test(c)) { if (c === k[n]) n++; } else if (k[n] === " " && c === k[n + 1]) n += 2; else break; } if (n === k.length && /^[\s.]*[\p{Lu}\p{N}]/u.test(text.slice(i))) return i; }
  return 0;
}
const onlyLabel = t => KNOWN.includes(t.toLowerCase().replace(/[^\p{L} ]/gu, "").trim());
const letters = t => (t.match(/\p{L}/gu) || []).length, bare = t => t.replace(/^[\s:]+|[\s:]+$/g, "");
export function spots(img, found) {
  const used = new Set(), out = [];
  const beside = (a, b) => Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]) > .5 * Math.min(a.box[3] - a.box[1], b.box[3] - b.box[1]), label = t => /[:\uff1a]\s*$/.test(t);
  const rows = found.toSorted((a, b) => a.box[0] - b.box[0]);
  rows.forEach((a, i) => {
    if (used.has(a) || !bare(a.text)) return;
    let [x0, y0, x1, y1] = a.box, name = "", text = a.text;
    const at = a.text.indexOf(":");
    if (at > 1 && letters(a.text.slice(0, at)) > 1 && bare(a.text.slice(at))) { const x = after(img, a.box, a.text, at); if (x) { name = bare(a.text.slice(0, at)); x0 = x - 2; text = a.text.slice(at + 1); } }
    else if (at < 0 && known(a.text)) { const i = known(a.text), x = after(img, a.box, a.text, i); if (x) { name = bare(a.text.slice(0, i)); x0 = x - 2; } }
    if (!label(a.text) && !onlyLabel(a.text)) for (const b of rows.slice(i + 1)) {                       // one value that the finder cut in two
      const h = y1 - y0; if (used.has(b) || !beside({ box: [x0, y0, x1, y1] }, b) || b.box[0] < x1 - .3 * h) continue;
      if (b.box[0] - x1 > .9 * h || label(b.text) || /^\s*:/.test(b.text)) break;
      used.add(b); x1 = b.box[2]; y0 = Math.min(y0, b.box[1]); y1 = Math.max(y1, b.box[3]);
    }
    const box = trim(img, [x0, y0, x1, y1]);
    if (!box) return;
    if (!name) { const left = rows.filter(b => b !== a && b.box[2] <= a.box[0] + .3 * (y1 - y0) && beside(a, b)).at(-1); if (left && (label(left.text) || /^\s*:/.test(a.text) || !/\d/.test(left.text))) name = bare(left.text); }
    out.push({ box, name: name.slice(0, 40), label: label(a.text), row: [a.box[1], a.box[0]] });
  });
  return out.toSorted((a, b) => Math.abs(a.row[0] - b.row[0]) > 8 ? a.row[0] - b.row[0] : a.row[1] - b.row[1]).map((s, i) => ({ ...s, id: i }));
}
