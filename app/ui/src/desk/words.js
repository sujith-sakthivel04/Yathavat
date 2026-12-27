/* The checker's reasons in plain words, and who gave the answer. Nothing here changes a decision. */
import { byStandin } from "../data/standin.js";

const PLAIN = [
  [/^location ambiguous.*/, "This label is printed more than once, so the right value is unclear"],
  [/^location absent.*/, "The label couldn’t be found on the page, so the answer can’t be checked"],
  [/^location blank.*/, "Nothing is printed after the label, but an answer came back"],
  [/^location (unclear|cut)[^:]*: (.*)/, "The place on the page is unclear: $2"],
  [/^the OCR reader saw None$/, "The OCR reader couldn’t read this value"],
];
export function plainReason(t) {
  for (const [re, to] of PLAIN) if (re.test(t)) return t.replace(re, to);
  t = t.replace(/(^|[\s(])(['"])(.*?)\2(?=$|[\s,.)])/g, "$1“$3”");
  return t[0].toUpperCase() + t.slice(1);
}

/* Where a field's answer came from. Every screen that shows one says so. */
/* The photo advice, as a person would say it. */
export const tip = t => t[0].toUpperCase() + t.slice(1) + ".";

export const FROM = { recorded: { short: "Recorded", long: "Recorded, real Patram 1.5", who: "Patram" }, example: { short: "Example", long: "Example, we wrote the AI’s answer", who: "The AI" },
  notebook: { short: "Kaggle", long: "From a Kaggle result file, read by Patram 1.5", who: "Patram" },
  live: { short: "Live", long: "Live, real Patram 1.5", who: "Patram" }, standin: { short: "Stand-in", long: "Stand-in answer, fake", who: "The stand-in" } };
/* The server words its messages for Patram. An answer that isn't Patram's is never shown as if it were. */
export const voice = (t, from) => from === "standin" ? byStandin(t) : from === "example" ? t.replace(/\bPatram’s\b/g, "the AI’s").replace(/\bPatram\b/g, "the AI").replace(/^the AI/, "The AI") : t;
export const TAG = { accept: "Accepted", review: "Needs a person", abstain: "Not printed", job_error: "Not read" };
