/* Where the pointer is, handed to CSS. Each lit element under it gets --mx and --my (pixels from its corner) and --px and --py (-1 to 1 from its middle).
   They are removed when the pointer leaves, so it springs back. Nothing runs on touch screens or for people who ask for reduced motion. */
const LIT = "button,.b-tilt,.b-paper:not(textarea),.u-well,.b-lens,.u-count,.u-scroll tr";
const VARS = ["--mx", "--my", "--px", "--py"];

const unit = (v, size) => (size ? Math.max(-1, Math.min(1, v / size * 2 - 1)) : 0);
export function fieldAt(box, x, y) {
  const mx = x - box.left, my = y - box.top;
  return { mx, my, px: unit(mx, box.width), py: unit(my, box.height) };
}

export const pointerAllowed = e => e.pointerType !== "touch" && !window.matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)").matches;

/* Returns the function that stops it. */
export function startPointerField(root) {
  let lit = new Set(), seen = null, frame = 0;
  const lamp = () => root.querySelector(".b-lamp");
  const clear = el => VARS.forEach(v => el.style.removeProperty(v));
  const rest = () => { seen = null; lit.forEach(clear); lit = new Set(); if (lamp()) lamp().style.translate = ""; };
  const paint = () => {
    frame = 0;
    if (!seen) return;
    const { target, x, y } = seen, next = new Set();
    for (let el = target; el && el !== root; el = el.parentElement) if (el.matches(LIT)) next.add(el);
    lit.forEach(el => next.has(el) || clear(el));
    const reads = [...next].map(el => [el, fieldAt(el.getBoundingClientRect(), x, y)]);       // every box is read before any style is written
    for (const [el, f] of reads) {
      el.style.setProperty("--mx", f.mx.toFixed(1) + "px"); el.style.setProperty("--my", f.my.toFixed(1) + "px");
      el.style.setProperty("--px", f.px.toFixed(3)); el.style.setProperty("--py", f.py.toFixed(3));
    }
    lit = next;
    if (lamp()) lamp().style.translate = `${Math.round((x / window.innerWidth - .5) * 120)}px ${Math.round((y / window.innerHeight - .5) * 90)}px`;
  };
  const move = e => {
    if (!pointerAllowed(e)) return rest();
    seen = { target: e.target, x: e.clientX, y: e.clientY };
    frame ||= requestAnimationFrame(paint);
  };
  root.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerleave", rest);
  window.addEventListener("blur", rest);
  window.addEventListener("scroll", rest, { passive: true });       // what was under the pointer has moved away
  return () => {
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerleave", rest);
    window.removeEventListener("blur", rest);
    window.removeEventListener("scroll", rest);
    cancelAnimationFrame(frame);
    rest();
  };
}
