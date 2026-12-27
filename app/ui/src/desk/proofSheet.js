/* A checked page as one file to print, mail or keep. It holds the pictures itself, so it opens anywhere without this website. */
import { FROM, TAG, plainReason, voice } from "./words.js";

const esc = t => String(t ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const INK = { accept: "#1f5a4b", review: "#9c3112", abstain: "#5c5348", job_error: "#9c3112" };
const picture = src => (/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(src || "") ? src : "");
export const wrote = f => (f.outcome === "accept" ? f.value : f.outcome === "abstain" ? "(nothing printed)" : "(held for a person)");

/* pictures: { page, [field key]: crop }, each a data address. log: the record, to give each decision's entry and fingerprint. */
export function proofSheet(sheet, pictures, entries, code, when) {
  const [w, h] = sheet.size || [1, 1], n = k => sheet.fields.filter(f => (f.outcome === "job_error" ? "review" : f.outcome) === k).length;
  const boxes = sheet.fields.map((f, i) => { const b = f.box || f.near; if (!b) return ""; const [x0, y0, x1, y1] = b.map(Number), p = w / 130; return `<rect x="${x0 - p}" y="${y0 - p}" width="${x1 - x0 + 2 * p}" height="${y1 - y0 + 2 * p}" fill="none" stroke="${INK[f.outcome] || "#555"}" stroke-width="${w / 300}"${f.outcome === "accept" ? "" : ` stroke-dasharray="${w / 90}"`}/><text x="${x1 + 2 * p}" y="${y1}" font-size="${w / 38}" font-weight="700" fill="${INK[f.outcome] || "#555"}">${i + 1}</text>`; }).join("");
  const rows = sheet.fields.map((f, i) => { const e = entries[f.key], why = f.outcome === "accept" ? "Both readers agree and no alarm fired" : f.reasons.map(t => voice(plainReason(t), f.from)).join(". ") || "Nothing is printed here", crop = picture(pictures[f.key]);
    return `<tr><td>${i + 1}</td><td><b>${esc(f.name)}</b><small>${esc(FROM[f.from]?.long)}</small></td><td>${crop ? `<img src="${crop}" alt="">` : ""}</td><td class="v">${esc(wrote(f))}</td><td style="color:${INK[f.outcome] || "#555"}"><b>${esc(TAG[f.outcome] || "Not read")}</b><small>${esc(why)}</small></td><td class="c">${e ? `${e.number}<small>${esc(e.hash.slice(0, 8))}</small>` : ""}</td></tr>`; }).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Yathavat proof sheet: ${esc(sheet.name)}</title><style>
*{box-sizing:border-box}body{font:14px/1.45 system-ui,sans-serif;color:#1f1812;background:#fff;max-width:980px;margin:24px auto;padding:0 20px}h1{font-size:25px;margin:0}header{display:flex;justify-content:space-between;gap:20px;align-items:end;border-bottom:3px solid #1f1812;padding-bottom:10px}header p{margin:0;text-align:right}small{display:block;color:#5c5348;font-size:12px;font-weight:400}
.t{display:flex;gap:26px;margin:14px 0;font-size:16px}figure{margin:0 auto 18px;position:relative;width:min(100%,460px);border:1px solid #cfc4b2}figure img,figure svg{display:block;width:100%}figure svg{position:absolute;inset:0;height:100%}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid #d8cdbb;overflow-wrap:anywhere}td img{max-width:190px;max-height:44px}.v{font:600 15px ui-monospace,Consolas,monospace}.c{font-family:ui-monospace,Consolas,monospace}
footer{margin-top:16px;color:#5c5348;font-size:12.5px}@media(max-width:640px){table{font-size:12.5px}td img{max-width:90px}th,td{padding:6px 5px}}@media print{body{margin:0;max-width:none}tr,figure{break-inside:avoid}figure{width:340px}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>
<header><div><h1>Proof sheet</h1><small>${esc(sheet.name)}</small></div><p><b>Yathavat</b><small>${esc(when)}</small></p></header>
<p class="t"><span><b>${n("accept")}</b> accepted</span><span><b>${n("review")}</b> for a person</span><span><b>${n("abstain")}</b> not printed</span></p>
${picture(pictures.page) ? `<figure><img src="${picture(pictures.page)}" alt="The page"><svg viewBox="0 0 ${Number(w)} ${Number(h)}" preserveAspectRatio="none">${boxes}</svg></figure>` : ""}
<table><thead><tr><th></th><th>Field</th><th>As printed</th><th>Value</th><th>Decision</th><th>Record</th></tr></thead><tbody>${rows}</tbody></table>
${sheet.warnings?.length ? `<p><b>Worth a look:</b> ${sheet.warnings.map(esc).join(". ")}.</p>` : ""}
<footer>Accepted means Patram and an OCR reader agreed at the printed spot and no alarm fired. It isn’t proof that the value is right. Held values are never filled in or corrected. Checker ${esc(code)}.</footer></body></html>`;
}

export async function asData(src) {
  if (!src || src.startsWith("data:")) return src;
  try { const b = await (await fetch(src)).blob(); return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); } catch { return ""; }
}
