/* Quick hints while the camera is open. A guide only: the photo itself is checked by the server after it is taken. */

/* One frame from the middle of the picture, as grey values. moved: how much it changed since the last one. */
export function grey(pixels) { const out = new Float32Array(pixels.length / 4); for (let i = 0; i < out.length; i++) out[i] = .299 * pixels[4 * i] + .587 * pixels[4 * i + 1] + .114 * pixels[4 * i + 2]; return out; }

export function look(now, width, before = null) {
  const sorted = Float32Array.from(now).sort(), at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))], paper = at(.7), contrast = paper - at(.01);
  let moved = 0;
  if (before?.length === now.length) { for (let i = 0; i < now.length; i++) moved += Math.abs(now[i] - before[i]); moved /= now.length; }
  /* How steep the edges of the letters are, compared with the difference between ink and paper. Sharp print changes from one to the other within a pixel or two. */
  const steps = [];
  for (let i = 0; i < now.length - 1; i++) if ((i + 1) % width) { const s = Math.abs(now[i + 1] - now[i]); if (s > contrast * .06) steps.push(s); }
  steps.sort((a, b) => a - b);
  const sharp = steps.length ? steps[Math.floor(steps.length * .95)] / Math.max(1, contrast) : 0;
  return { paper, contrast, moved, sharp, ink: steps.length / now.length };
}

export function hint({ paper, contrast, moved, sharp, ink }) {
  if (paper < 80) return ["Too dark. Find more light.", false];
  if (contrast < 45 || ink < .004) return ["Point the camera at the page.", false];
  if (moved > 9) return ["Hold still.", false];
  if (sharp < .2) return ["Too blurry. Hold still, or move back a little to focus.", false];
  return ["Looks good. Fit the whole page, then take the photo.", true];
}
