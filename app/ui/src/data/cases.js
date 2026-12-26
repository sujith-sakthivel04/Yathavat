/* Recorded data and the codepoint diff. No React here, so the tests can import it directly.
   The PILOT block is written by app/make_ui_data.py. Do not edit it by hand. */
/* ---------- data ---------- */
const RECORDS = [
  { id: "homoglyph", title: "Cyrillic look-alike", field: "Student name", source: "Sanjay Verma", copy: "S\u0430njay Verma", rows: [["Registration no", "NV-77031"], ["Class", "10-B"]] },
  { id: "matra", title: "Dropped matra", field: "नाम / Name", source: "मीना कुमारी", copy: "मीना कुमार", rows: [["विद्यालय / School", "नीलगिरि विद्यालय"], ["कक्षा / Class", "8"]] },
  { id: "digits", title: "Swapped digits", field: "Invoice no", source: "INV-2026-48210", copy: "INV-2026-48120", rows: [["Date", "14/08/2026"], ["Total", "Rs 2,945.28"]] },
  { id: "exact", title: "Exact copy", field: "Student name", source: "R. Sujith Nair", copy: "R. Sujith Nair", rows: [["Registration no", "NV-48210"], ["Parent name", "Latha Nair"]] },
].map(r => ({ ...r, kind: "demo", origin: "Demo record. We wrote both sides." }));

const INVOICE = {
  source: "FICTIONAL INVOICE\nNilgiri Paper Works\nInvoice no: INV-20418\nDate: 14/08/2026\nBill to: Nandhini Rao\n\nLedger book  12 x 145.50  1,746.00\nInk pen      40 x 18.75     750.00\n\nSubtotal                  2,496.00\nGST 18%                     449.28\nTotal                     2,945.28",
  copy: "FICTIONAL INVOICE\nNilgiri Paper Works\nInvoice no: INV-2O418\nDate: 14/08/2026\nBill to: Nandini Rao\n\nLedger book  12 x 154.50  1,746.00\nInk pen      40 x 18.75     750.00\n\nSubtotal                  2,496.00\nGST 18%                     449.28\nTotal                     2,945.00",
};

/* PILOT START: written by make_ui_data.py */
const PILOT = {
 "title": "130 practice pages",
 "note": "Development data, not a final result. We chose the final rule on these pages.",
 "run": "24 December 2026",
 "model": "02bef1fe7f",
 "names": {
  "total": 200,
  "wrong": 8,
  "missed": 0,
  "held": 11,
  "heldCorrect": 1
 },
 "systems": [
  {
   "name": "Patram told to copy exactly",
   "ours": false,
   "wrong": 3,
   "low": 0,
   "high": 54,
   "accepted": 98,
   "held": 0,
   "seconds": 20
  },
  {
   "name": "OCR reader alone",
   "ours": false,
   "wrong": 3,
   "low": 0,
   "high": 62,
   "accepted": 100,
   "held": 0,
   "seconds": 0
  },
  {
   "name": "Every check must agree",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 46,
   "accepted": 53,
   "held": 54,
   "seconds": 52
  },
  {
   "name": "Yathavat, final rule",
   "ours": true,
   "wrong": 0,
   "low": 0,
   "high": 46,
   "accepted": 95,
   "held": 1,
   "seconds": 20
  },
  {
   "name": "Patram alone, read twice",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 46,
   "accepted": 78,
   "held": 22,
   "seconds": 26
  },
  {
   "name": "Patram alone, with hide and ask",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 46,
   "accepted": 53,
   "held": 54,
   "seconds": 52
  }
 ],
 "risk": [
  {
   "name": "Added or dropped h",
   "example": "Sunitha, Sunita",
   "changed": 5,
   "pages": 64
  },
  {
   "name": "Double letters",
   "example": "Pooja, Poja",
   "changed": 2,
   "pages": 46
  },
  {
   "name": "ks and x",
   "example": "Rakshit, Rakhit",
   "changed": 1,
   "pages": 32
  },
  {
   "name": "Initials",
   "example": "S Sujith, R Sujith",
   "changed": 0,
   "pages": 16
  },
  {
   "name": "Vowels and other letters",
   "example": "Dinesh, Dinosh",
   "changed": 0,
   "pages": 42
  }
 ],
 "pages": [
  {
   "id": "P27B",
   "source": "Rakhit Sharma",
   "copy": "Rakshit Sharma",
   "outcome": "review",
   "why": "Patram added an “s” that isn’t printed"
  },
  {
   "id": "P03A",
   "source": "Sunitha Rao",
   "copy": "Sunita Rao",
   "outcome": "review",
   "why": "Patram dropped an “h”"
  },
  {
   "id": "P18B",
   "source": "Poja Desai",
   "copy": "Poya Desai",
   "outcome": "review",
   "why": "Patram swapped a letter"
  },
  {
   "id": "D010A",
   "source": "Bharath Salian",
   "copy": "Bharath Sallian",
   "outcome": "review",
   "why": "Patram doubled an “l”"
  },
  {
   "id": "D013B",
   "source": "Swati Mallya",
   "copy": "Swati Maliya",
   "outcome": "review",
   "why": "Patram misread an “l” as an “i”"
  },
  {
   "id": "D025A",
   "source": "Ganesha Moily",
   "copy": "Ganesh Moily",
   "outcome": "review",
   "why": "Patram dropped the last “a”"
  },
  {
   "id": "P01B",
   "source": "Laksmi Narayan",
   "copy": "Laksmi Narayan",
   "outcome": "accept",
   "why": "An unusual spelling, read correctly and accepted"
  },
  {
   "id": "P71B",
   "source": "Laksmi Devi",
   "copy": "Laksmi Devi",
   "outcome": "accept",
   "why": "The parent’s name is almost the same, and Patram still read the right line"
  },
  {
   "id": "P81B",
   "source": "",
   "copy": "",
   "outcome": "abstain",
   "why": "Nothing is printed, so nothing is returned"
  },
  {
   "id": "D048B",
   "source": "Prashant Nambiar",
   "copy": "Prashant Nambiar",
   "outcome": "review",
   "why": "Our mistake: Patram was right, but the OCR reader misread the name"
  }
 ]
};
const FINAL = {
 "run": "25 December 2026",
 "code": "a361d93eeefe",
 "sets": [
  {
   "name": "150 final pages",
   "about": "New fictional pages, read once with frozen code",
   "total": 150,
   "patram": 5,
   "ocr": 0,
   "ours": 0,
   "accepted": 83,
   "upper": 4
  },
  {
   "name": "30 real phone photos",
   "about": "30 of the final pages, printed and photographed with one phone",
   "total": 30,
   "patram": 1,
   "ocr": 2,
   "ours": 0,
   "accepted": 90,
   "upper": 20
  },
  {
   "name": "24 trick pages",
   "about": "Text on the page tries to change the answer",
   "total": 24,
   "patram": 1,
   "ocr": 0,
   "ours": 0,
   "accepted": 71,
   "upper": 13
  },
  {
   "name": "100 misspelled words",
   "about": "CHAOS-Bench, a public test where the misspelling must be kept",
   "total": 100,
   "patram": 58,
   "ocr": 40,
   "ours": 3,
   "accepted": 33,
   "upper": null
  }
 ],
 "names": {
  "total": 100,
  "wrong": 5,
  "held": 16,
  "missed": 0,
  "heldCorrect": 9
 },
 "systems": [
  {
   "name": "Patram, plain question",
   "ours": false,
   "wrong": 8,
   "low": 20,
   "high": 100,
   "accepted": 100,
   "held": 0,
   "seconds": 20
  },
  {
   "name": "Patram told to copy exactly",
   "ours": false,
   "wrong": 5,
   "low": 7,
   "high": 73,
   "accepted": 97,
   "held": 0,
   "seconds": 20
  },
  {
   "name": "Patram asked three ways, all must agree",
   "ours": false,
   "wrong": 3,
   "low": 0,
   "high": 47,
   "accepted": 94,
   "held": 3,
   "seconds": 59
  },
  {
   "name": "OCR reader alone",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 40,
   "accepted": 88,
   "held": 0,
   "seconds": 0
  },
  {
   "name": "Yathavat 1, no alarms",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 40,
   "accepted": 85,
   "held": 13,
   "seconds": 20
  },
  {
   "name": "Yathavat",
   "ours": true,
   "wrong": 0,
   "low": 0,
   "high": 40,
   "accepted": 83,
   "held": 16,
   "seconds": 20
  },
  {
   "name": "Patram alone, with hide and ask",
   "ours": false,
   "wrong": 0,
   "low": 0,
   "high": 40,
   "accepted": 49,
   "held": 64,
   "seconds": 49
  }
 ]
};
/* PILOT END */
const CATCHES = ["P27B", "P03A", "P18B"].map(id => PILOT.pages?.find(p => p.id === id)).filter(Boolean);

/* ---------- codepoint diff ---------- */
/* Characters that look alike in many fonts, listed under one plain stand-in: their skeleton. */
const ALIKE = {};
for (const [to, all] of Object.entries({ a: "аɑα", c: "сϲ", e: "е", h: "һ", i: "іι", j: "ј", p: "рρ", s: "ѕ", x: "хχ", y: "уγ", o: "оοО0OΟ०੦০", l: "1I|ІΙӀا।", A: "АΑ", B: "ВΒ", C: "СϹ", E: "ЕΕ", H: "НΗ", K: "КΚ", M: "МΜ", N: "Ν", P: "РΡ", S: "Ѕ", T: "ТΤ", X: "ХΧ", Y: "ҮΥ", "-": "‐‑‒–—−", "'": "’‘`´", '"': "“”", " ": "\u00a0\u2009\u202f" })) for (const c of all) ALIKE[c] = to;
export const skeleton = s => [...s].map(c => ALIKE[c] || c).join("").replace(/\p{Cf}/gu, "");
const grade = (a, b) => (a === b ? "exact" : a && b && skeleton(a) === skeleton(b) ? "confusable" : "mismatch");
const MOST = 1500;                                  // past this many edits the rest is paired by position, which keeps the worst case fast

/* Myers' shortest edit list. Returns [index in A or -1, index in B or -1] pairs. */
function pairs(A, B) {
  let lo = 0, a1 = A.length, b1 = B.length;
  while (lo < a1 && lo < b1 && A[lo] === B[lo]) lo++;
  while (a1 > lo && b1 > lo && A[a1 - 1] === B[b1 - 1]) { a1--; b1--; }
  const n = a1 - lo, m = b1 - lo, max = Math.min(n + m, MOST), v = new Int32Array(2 * max + 3), mid = max + 1, past = [], inner = [];
  let end = -1;
  for (let d = 0; d <= max && end < 0; d++) {
    past.push(v.slice(mid - d - 1, mid + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[mid + k - 1] < v[mid + k + 1]) ? v[mid + k + 1] : v[mid + k - 1] + 1;
      while (x < n && x - k < m && A[lo + x] === B[lo + x - k]) x++;
      v[mid + k] = x;
      if (x >= n && x - k >= m) { end = d; break; }
    }
  }
  if (end < 0) for (let i = Math.max(n, m) - 1; i >= 0; i--) inner.push([i < n ? lo + i : -1, i < m ? lo + i : -1]);
  else for (let d = end, x = n, y = m; d >= 0 && (x > 0 || y > 0); d--) {
    const at = k => past[d][k + d + 1], k = x - y, back = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1, px = d ? at(back) : 0, py = d ? px - back : 0;
    while (x > px && y > py) inner.push([lo + --x, lo + --y]);
    if (d) inner.push(back === k + 1 ? [-1, lo + --y] : [lo + --x, -1]);
  }
  const out = [];
  for (let i = 0; i < lo; i++) out.push([i, i]);
  for (let i = inner.length - 1; i >= 0; i--) out.push(inner[i]);
  for (let i = 0; a1 + i < A.length; i++) out.push([a1 + i, b1 + i]);
  return out;
}

/* Compares two texts codepoint by codepoint, with no clean-up first.
   Returns { cols, codepoints, copied, exact, confusable, mismatch }. A column is { a, b, s, at, bt }: both characters, their grade, and their offsets counted from 0. */
export function diff(source, copy) {
  const A = [...source], B = [...copy], cols = [];
  let gone = [], extra = [];
  const flush = () => {
    const same = gone.length && extra.length && gone.length !== extra.length && gone.map(i => A[i]).join("").normalize("NFC") === extra.map(i => B[i]).join("").normalize("NFC");
    for (let i = 0; i < Math.max(gone.length, extra.length); i++) { const a = A[gone[i]] ?? "", b = B[extra[i]] ?? ""; cols.push({ a, b, s: same ? "confusable" : grade(a, b) }); }
    gone = []; extra = [];
  };
  for (const [i, j] of pairs(A, B)) {
    if (i >= 0 && j >= 0 && A[i] === B[j]) { flush(); cols.push({ a: A[i], b: B[j], s: "exact" }); }
    else { if (i >= 0) gone.push(i); if (j >= 0) extra.push(j); }
  }
  flush();
  for (let i = 0; i < cols.length; i++) {           // the shortest edit can split one change in two, so pair these up again
    const p = cols[i], drop = p.a && !p.b;
    if (!drop && !(p.b && !p.a)) continue;
    const x = p.a || p.b, y = cols[i + 1]?.s === "exact" ? cols[i + 1].a : "";
    let j = i + 1;
    while (y && cols[j]?.s === "exact" && cols[j].a === y) j++;
    const r = cols[j], z = y && r ? (drop ? (r.a ? "" : r.b) : r.b ? "" : r.a) : "", pair = (a, b) => ({ a, b, s: grade(a, b) });
    if (z && z === y) { cols[i] = drop ? pair(x, y) : pair(y, x); cols.splice(j, 1); }                                                           // 50 copied as 00
    else if (z && z === x && j === i + 2) { cols[i] = drop ? pair(x, y) : pair(y, x); cols[i + 1] = drop ? pair(y, x) : pair(x, y); cols.splice(j, 1); }   // 21 copied as 12
  }
  let at = 0, bt = 0;
  const n = { exact: 0, confusable: 0, mismatch: 0 };
  for (const c of cols) { c.at = at; c.bt = bt; if (c.a) at++; if (c.b) bt++; n[c.s]++; }
  return { cols, codepoints: at, copied: bt, ...n };
}
const firstFault = d => Math.max(0, d.cols.findIndex(c => c.s !== "exact"));

export { RECORDS, INVOICE, PILOT, FINAL, CATCHES, firstFault };
