/* Opens the file that the Kaggle notebook saves. Anyone can edit a file, so it is copied piece by piece and nothing in it is trusted to be markup or a link.
   A file is refused if a decision in it doesn't fit its own evidence, because the frozen checker could not have written it. */
export const VERSION = 1, MAX_FILE = 40 * 1024 * 1024, MAX_SHEETS = 20;
const OUTCOMES = ["accept", "review", "abstain", "job_error"], PICTURE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const bad = why => { throw new Error(why); }, broken = () => bad("This file is damaged. Download yathavat-result.json from the notebook again.");
const text = (x, most = 400) => (typeof x === "string" && x.length <= most ? x : broken()), maybe = (x, most) => (x === null || x === undefined ? null : text(x, most));
const list = (x, most, each) => (Array.isArray(x) && x.length <= most ? x.map(each) : broken()), number = x => (Number.isFinite(x) ? x : broken());
const box = x => (x === null || x === undefined ? null : Array.isArray(x) && x.length === 4 ? x.map(number) : broken());
const image = x => (typeof x === "string" && PICTURE.test(x) ? x : broken()), oneOf = (x, all) => (all.includes(x) ? x : broken());

const cell = c => ({ c: text(c?.c, 8), s: oneOf(c?.s, ["same", "differs", "missing", "none"]) });
function field(f) {
  const r = f?.record || broken(), outcome = oneOf(f.outcome, OUTCOMES), value = maybe(f.value), answer = maybe(f.answer);
  if ((outcome === "accept") !== !!value || r.outcome !== outcome || (r.value ?? null) !== value || (value && r.readings?.patram !== answer)) broken();
  return { key: text(f.key, 80), name: text(f.name, 80), label: maybe(f.label, 80), state: "done", outcome, value, answer, from: "notebook", reasons: list(f.reasons, 20, x => text(x)), warnings: list(f.warnings, 20, x => text(x)),
    box: box(f.box), near: box(f.near), image: f.image ? image(f.image) : null, checks: list(f.checks, 10, c => ({ name: text(c?.name, 60), ok: oneOf(c?.ok, [true, false, null]), text: text(c?.text) })),
    grid: f.grid ? list(f.grid, 3, g => ({ who: text(g?.who, 60), cells: list(g?.cells, 600, cell) })) : null, doubt: f.doubt ? list(f.doubt, 2, number) : null, doubt_text: maybe(f.doubt_text),
    record: { type: "decision", page: text(r.page, 64), document: text(r.document, 200), field: text(r.field, 80), label: maybe(r.label, 80), outcome, value, reasons: list(r.reasons, 20, x => text(x)), warnings: list(r.warnings, 20, x => text(x)),
      code: text(r.code, 40), model: text(r.model, 160), readings: { patram: answer, ocr: maybe(r.readings.ocr), second: maybe(r.readings.second) }, box: box(r.box), source: "notebook" } };
}

/* Returns the pages in the file, ready for the desk. `code` is the frozen checker this website reports. */
export function carried(raw, code) {
  let d;
  try { d = JSON.parse(raw); } catch { broken(); }
  if (!d || typeof d !== "object" || !("yathavat" in d)) bad("This isn’t a result from the Yathavat notebook. Choose yathavat-result.json.");
  if (d.yathavat !== VERSION || d.code !== code) bad("This file was made by a different version of Yathavat, so it can’t be shown here.");
  const sheets = list(d.sheets, MAX_SHEETS, s => ({ name: text(s?.name, 200), state: "done", mine: true, size: list(s.size, 2, number), photo: list(s.photo, 20, x => text(x)), warnings: list(s.warnings, 20, x => text(x)), image: image(s.image), fields: list(s.fields, 20, field) }));
  if (!sheets.length) bad("There are no pages in this file.");
  if (sheets.some(s => s.fields.some(f => f.record.code !== code))) broken();
  return sheets;
}
