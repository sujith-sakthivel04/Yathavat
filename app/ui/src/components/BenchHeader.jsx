import { m, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { Lamp, Lock, Logo, SoundOff, SoundOn, Sun } from "./marks.jsx";
import { Fx, Pill, useScrolled } from "../lib.jsx";

/* Overview is -1; the views after it are 0 to 4. */
export const TABS = [[-1, "Overview"], [4, "Form desk"], [3, "Benchmarks"], [2, "Flagged diffs"], [0, "Name check"], [1, "Page audit"]];
const TAB_SPRING = { type: "spring", stiffness: 420, damping: 34 };

/* Say "local" only when the page really is served from this computer. */
const LOCAL = ["localhost", "127.0.0.1", "[::1]", ""].includes(window.location.hostname);

/* The status in fewer words, for when the row is tight. */
const SHORT = { "Recorded answers": "Recorded", "Stand-in model": "Stand-in", "Patram 1.5 live": "Patram live", "Patram is loading": "Loading", "Patram didn’t load": "No Patram" };

export default function BenchHeader({ mode, state, sound, onSound, theme, onTheme, tab, onTab, onHome, onPalette }) {
  const flip = e => {       // the new theme opens from where the switch was pressed; a key press has no point, so it opens from the middle of the switch
    const r = e.currentTarget.getBoundingClientRect();
    onTheme(e.detail ? e.clientX : r.x + r.width / 2, e.detail ? e.clientY : r.y + r.height / 2);
  };
  const still = useReducedMotion(), scrolled = useScrolled(), nav = useRef(null);
  useEffect(() => {       // on a phone the row of tabs scrolls sideways, so the current one is brought into view
    const row = nav.current, on = row.querySelector("[aria-current]");
    if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2 });
  }, [tab]);
  return (
    <header className="b-head">
      <button type="button" className="b-brand" aria-label="यथावत Yathavat, verbatim proof press. Return to Overview" title="Return to Overview" onClick={onHome}>
        <Fx /><Logo /><span><span className="b-name"><span lang="hi">यथावत</span><span>Yathavat</span></span><small>Verbatim proof press{LOCAL && " · local"}</small></span></button>
      <nav ref={nav} className="b-nav" aria-label="Sections">{TABS.map(([i, t]) => <button key={t} aria-current={i === tab ? "page" : undefined} onClick={() => onTab(i)}>
        <Fx />{i === tab && <Pill id="activeBenchTab" on={tab} className="b-navPill" spring={TAB_SPRING} />}<span>{t}</span></button>)}</nav>
      <div className="b-status">
        <button className="b-cmd" aria-label="⌘K Quick proof palette" aria-keyshortcuts="Meta+K Control+K" title="Jump: ⌘K, or Ctrl+K" onClick={onPalette}><Fx /><kbd>⌘K</kbd></button>
        <button className="b-theme" aria-pressed={theme === "dark"} aria-label="Light Dark theme switch, pressed for dark" title={theme === "dark" ? "Dark theme is on" : "Light theme is on"} onClick={flip}><Fx /><i className="b-thumb" aria-hidden="true" />
          <span className="light"><Sun size={14} /><span className="word">Light</span></span><span className="dark"><Lamp size={14} /><span className="word">Dark</span></span></button>
        <span className={"b-mode " + state} role="status"><i aria-hidden="true" /><span className="long">{mode}</span><span className="short">{SHORT[mode]}</span></span>
        <span className="b-never"><Lock size={12} />Never corrects a value</span>
        <button className="b-sound" aria-pressed={sound} aria-label="Detent click sound" title={sound ? "Click sound on" : "Click sound off"} onClick={onSound}><Fx />{sound ? <SoundOn /> : <SoundOff />}</button>
      </div>
      {!still && <m.i className="b-progress" aria-hidden="true" style={{ scaleX: scrolled }} />}
    </header>
  );
}
