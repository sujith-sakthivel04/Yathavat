/* The proof slip: a plain-text receipt of one record, built only from the two strings, the diff of them and the person's verdict. */
import { unicodeName } from "./names.js";

const code = c => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")} ${unicodeName(c) ?? "(name not in the built-in table)"}`;
const at = n => String(n).padStart(3, "0");
const block = t => (t ? t.split("\n").map(l => "  " + l).join("\n") : "  (blank)");

export function proofSlip({ provenance, source, copy, d, verdict }) {
  const off = d.cols.filter(c => c.s !== "exact");
  const lines = off.slice(0, 500).map(c => `  ${c.a ? `source ${at(c.at)} ${code(c.a)}` : "source: nothing"}  ->  ${c.b ? `copy ${at(c.bt)} ${code(c.b)}` : "copy: nothing"}  [${!c.a ? "added" : !c.b ? "dropped" : c.s}]`);
  if (off.length > 500) lines.push(`  and ${off.length - 500} more`);
  return ["YATHAVAT PROOF SLIP", `Provenance: ${provenance}`, "Source:", block(source), "AI copy:", block(copy),
    "Differing codepoints (offsets count from 0):", ...(off.length ? lines : ["  None. Every codepoint matches."]),
    `Verdict: ${verdict || "Not judged"}`, "Yathavat never corrects a value."].join("\n");
}
