/* The record as a spreadsheet. A held value is left blank with the reason beside it, never filled with a guess. */
import { plainReason } from "./words.js";

export const HEAD = ["Document", "Field", "Value", "Status", "Reason", "Warning", "Where the answer came from", "Record entry", "Page fingerprint"];
const FROM = { recorded: "Example, recorded from Patram 1.5", example: "Example, written by us", notebook: "Kaggle result file, Patram 1.5", live: "Live Patram 1.5", standin: "Stand-in model, fake" };
const DECIDED = { accept: "Accepted", review: "Needs a person", abstain: "Not printed", job_error: "Not read" };
const JUDGED = { confirmed: "Confirmed by a person", rejected: "Rejected by a person", "asked for a new photo": "New photo needed" };

/* One row for each decision. A person's latest answer wins; a confirmed value is the answer exactly as it was read. */
export function rows(log, name = f => f) {
  const said = new Map(log.filter(e => e.type === "person").map(e => [e.about, e]));
  return log.filter(e => e.type === "decision").map(e => {
    const p = said.get(e.number);
    const value = e.outcome === "accept" ? e.value : p?.choice === "confirmed" ? e.readings.patram : null;
    return [e.document || "", name(e.field), value || "", p ? JUDGED[p.choice] : DECIDED[e.outcome], value ? (p ? "Checked by " + p.who : "") : e.reasons.map(plainReason).join(". "),
      e.warnings.join(". "), FROM[e.source] || e.source, e.number, e.page];
  });
}

/* ---------- CSV ---------- */
/* A value that a spreadsheet would run as a formula is not written to a CSV. The Excel file holds every value as plain text. */
export function csv(table) {
  const cell = x => { const t = String(x); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const safe = r => r.map(x => (/^[=+\-@\t\r]/.test(String(x)) ? "(starts with a formula sign, see the Excel file)" : x));
  return "\ufeff" + [HEAD, ...table.map(safe)].map(r => r.map(cell).join(",") + "\r\n").join("");
}

/* ---------- Excel ---------- */
const xml = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");
const TOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PKG = "http://schemas.openxmlformats.org/package/2006";
const letter = i => String.fromCharCode(65 + i);
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = data => { let c = -1; for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

/* A zip with nothing compressed, which is all a small .xlsx needs. */
export function zip(files) {
  const parts = [], index = [], enc = new TextEncoder();
  let at = 0;
  for (const [path, text] of files) {
    const name = enc.encode(path), data = enc.encode(text), head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46)), sum = crc(data);
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true); };
    head.setUint32(0, 0x04034b50, true); common(head, 4);
    entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); common(entry, 6); entry.setUint32(42, at, true);
    parts.push(head, name, data); index.push(entry, name);
    at += 30 + name.length + data.length;
  }
  const size = index.reduce((n, x) => n + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22);
  let to = 0;
  for (const x of [...parts, ...index, end]) { out.set(x instanceof Uint8Array ? x : new Uint8Array(x.buffer), to); to += x.byteLength; }
  return out;
}

/* Every value is written as text, so Excel can't turn 007 into 7 or a date of birth into another format. */
export function xlsx(table) {
  const text = (v, c, r, s = 0) => (v === "" ? "" : `<c r="${letter(c)}${r}" t="inlineStr"${s ? ` s="${s}"` : ""}><is><t xml:space="preserve">${xml(v)}</t></is></c>`);
  const sheet = [HEAD, ...table].map((row, i) => `<row r="${i + 1}">${row.map((v, c) => (typeof v === "number" ? `<c r="${letter(c)}${i + 1}"><v>${v}</v></c>` : text(v, c, i + 1, i ? 2 : 1))).join("")}</row>`).join("");
  const widths = [26, 24, 30, 24, 52, 30, 34, 13, 68].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return zip([
    ["[Content_Types].xml", `${TOP}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `${TOP}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${TOP}<workbook ${MAIN} xmlns:r="${REL}"><sheets><sheet name="Values" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${TOP}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${TOP}<styleSheet ${MAIN}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${TOP}<worksheet ${MAIN}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${sheet}</sheetData></worksheet>`],
  ]);
}
