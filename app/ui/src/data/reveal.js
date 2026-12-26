/* The X-ray: which codepoints get written out as a bracketed token. The string itself is never changed, only what is drawn. */
const NAMES = { "\u200c": "ZWNJ", "\u200d": "ZWJ", "\u200b": "ZWSP", "\u00a0": "NBSP" };
export function token(c, trailing = false) {
  if (NAMES[c]) return `[${NAMES[c]}]`;
  if (c === " ") return trailing ? "[SP]" : null;
  return /[\p{M}\p{Cf}\p{Zs}]/u.test(c) ? `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]` : null;
}
/* Offsets of the spaces that end a line or the whole text. */
export function trailingSpaces(text) {
  const all = [...text], out = new Set();
  let end = true;
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i] === "\n") end = true; else if (end && all[i] === " ") out.add(i); else end = false;
  }
  return out;
}
/* A stretch of text cut into plain pieces and tokens. `o` is the codepoint offset of the piece inside the stretch. */
export function pieces(text, trailing = () => false) {
  const out = [];
  [...text].forEach((c, o) => {
    const t = token(c, trailing(o)), last = out.at(-1);
    if (t) out.push({ t, o, token: true }); else if (last && !last.token) last.t += c; else out.push({ t: c, o });
  });
  return out;
}
