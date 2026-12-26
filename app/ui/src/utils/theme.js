/* The two warm themes. html[data-theme] picks one: index.html sets it before the first paint, and this changes it. Light unless dark was chosen. */
export const KEY = "yathavat-theme";
export const PAGE = { light: "#F3ECE0", dark: "#17110C" };       // --field-bg of each theme, needed before and outside the stylesheet

function saved() { try { return localStorage.getItem(KEY); } catch { return null; } }
export const readTheme = () => document.documentElement.dataset.theme || (saved() === "dark" ? "dark" : "light");
export function saveTheme(theme) { try { localStorage.setItem(KEY, theme); } catch { /* storage is blocked: the choice lasts for this visit */ } }
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", PAGE[theme]);
}

/* How far the circle must grow from (x, y) to reach the farthest corner. */
export const reach = (x, y, width, height) => Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

/* Runs `flip`, which changes to `theme`, behind a circle that opens from (x, y). People who ask for reduced motion get the change at once. */
export function irisReveal(x, y, theme, flip) {
  document.querySelectorAll(".b-iris").forEach(el => el.remove());       // an earlier disc never outlives the next press
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return flip();
  const root = document.documentElement, r = reach(x, y, window.innerWidth, window.innerHeight);
  if (document.startViewTransition) {
    root.style.setProperty("--theme-x", x + "px"); root.style.setProperty("--theme-y", y + "px"); root.style.setProperty("--theme-r", r + "px");
    const t = document.startViewTransition(flip);
    // While the circle opens, the browser hands every press to <html>. A second press on the switch is passed on by hand.
    const again = e => {
      const button = document.querySelector(".b-theme"), box = button?.getBoundingClientRect();
      if (e.target === root && box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom) button.click();
    };
    document.addEventListener("click", again);
    t.ready.catch(() => {});       // a second change skips the first circle, which is fine
    const late = setTimeout(() => t.skipTransition(), 1200);       // a circle that stalls is skipped, so the old picture can't stay on the screen
    t.finished.catch(() => {}).finally(() => { clearTimeout(late); document.removeEventListener("click", again); });
    return;
  }
  const disc = document.createElement("div");
  if (!disc.animate) return flip();
  disc.className = "b-iris";
  disc.setAttribute("aria-hidden", "true");
  disc.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;background:${PAGE[theme]}`;
  document.body.append(disc);
  const half = { duration: 230, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" };
  let flipped = false;
  const once = () => { if (!flipped) { flipped = true; flip(); } };
  const done = () => { clearTimeout(late); once(); disc.remove(); };
  const late = setTimeout(done, 900);       // animations can stall, as in a background tab, and a stalled disc would cover the page
  disc.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], half).finished       // the screen is covered at the midpoint, so the change there is unseen
    .then(() => { once(); return disc.animate([{ opacity: 1 }, { opacity: 0 }], half).finished; })
    .catch(() => {}).finally(done);
}
