/* The scored rule (yathavat/text.py and checker.py) and the later hold-only check (app/sheet.py), written again for the browser. tests compare it with the Python.
   Two alarms are missing here: look-alike letters need Tesseract, which doesn't run on this page, so a person should still look at I, l, 1, O and 0. */
const alnum = c => /[\p{L}\p{N}]/u.test(c);
export const tidy = s => s.normalize("NFC").replace(/\s+/g, " ").trim();
const look = s => s.replaceAll("I", "l"), only = s => [...s].filter(alnum).join(""), key = s => only(s.toLowerCase()), has = s => /\p{Nd}/u.test(s);
const PLAIN = { "\u2018": "'", "\u2019": "'", "`": "'", "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2212": "-", I: "l" };
const marks = t => [...t.normalize("NFC")].map(c => PLAIN[c] || c).join("").replace(/\s+/g, "").replace(/^[.:'"]+|[.:'"]+$/g, "").toLowerCase();

export function odd(answer) {
  const words = answer.split(/\s+/).filter(Boolean), capital = has(answer) || words.some(w => /^\p{Lu}/u.test(w) && w[0] !== "I");
  return words.filter(w => (w[0] === "l" && capital) || /[a-z]I/.test(w) || (has(w) && w.includes("l")));
}
export function marksDiffer(answer, ocr) {
  if (/[\p{Cf}\p{Cc}\p{Co}\p{Cn}]/u.test(answer)) return "The answer has a hidden character in it";
  const a = marks(answer), b = marks(ocr), signs = (t, skip = "") => [...t].filter(c => !alnum(c) && !skip.includes(c)).sort(), many = (l, c) => l.filter(x => x === c).length;
  if (has(answer) ? a !== b || ocr.split(/\s+/).filter(Boolean).length > answer.split(/\s+/).filter(Boolean).length : signs(b).some(c => many(signs(b), c) > many(signs(a), c)) || signs(a, ".,").join("") !== signs(b, ".,").join("")) return "The spaces or punctuation differ";
  return null;
}
/* { outcome: accept or review, reasons }. The answer is never changed, and nothing else is offered in its place. */
export function decide(answer, ocr, photo = []) {
  if (!ocr) return { outcome: "review", reasons: ["The second reader couldn’t read this spot", ...photo] };
  const out = [];
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(answer + ocr)) out.push("This page’s reader is for printed English only");
  if (key(look(tidy(answer))) !== key(look(ocr))) return { outcome: "review", reasons: ["The two readings differ", ...out, ...photo] };
  if (only(look(tidy(answer))) !== only(look(ocr))) out.push("The capital letters differ");
  else if (only(tidy(answer)) !== only(tidy(ocr))) out.push("One reading has a capital I where the other has a small l");   // hold-only, not in the scored rule
  odd(tidy(answer)).forEach(w => out.push(`“${w}” mixes up I and l, which look the same in print`));
  const m = marksDiffer(answer.trim(), ocr); if (m) out.push(m);
  out.push(...photo);
  return { outcome: out.length ? "review" : "accept", reasons: out };
}
