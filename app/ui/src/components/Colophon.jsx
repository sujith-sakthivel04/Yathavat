/* The printer's colophon: where records come from, the keyboard keys as keys you can press, and the notice about the pages. */
import { memo } from "react";
import { Fx } from "../lib.jsx";

export default memo(function Colophon({ marks, onOffset, onVerdict, onMarks, onJump }) {
  return (
    <footer className="b-colophon">
      <svg className="b-register" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 0v14M0 7h14" /><circle cx="7" cy="7" r="3.5" /></svg>
      <ul aria-label="Provenance key"><li><i className="fiction" />Fictional specimen</li><li><i className="recorded" />Recorded Patram 1.5</li><li><i className="dev" />Development data</li><li><i className="standin" />Stand-in model</li></ul>
      <div className="b-keys" role="group" aria-label="Keyboard shortcuts">
        <span><button type="button" aria-label="Previous offset" aria-keyshortcuts="ArrowLeft" title="Previous offset" onClick={() => onOffset(-1)}><Fx /><kbd>←</kbd></button>
          <button type="button" aria-label="Next offset" aria-keyshortcuts="ArrowRight" title="Next offset" onClick={() => onOffset(1)}><Fx /><kbd>→</kbd></button> Offset</span>
        <button type="button" title="Go to the three verdicts. Nothing is recorded until you choose one." onClick={onVerdict}><Fx /><kbd>1–3</kbd><span>Verdict</span></button>
        <button type="button" aria-pressed={marks} title="Show or hide hidden and combining marks. Holding Alt does the same." onClick={onMarks}><Fx /><kbd>Alt</kbd><span>Hidden marks</span></button>
        <button type="button" className="b-jump" aria-keyshortcuts="Meta+K Control+K" title="Quick proof palette: ⌘K, or Ctrl+K" onClick={onJump}><Fx /><kbd>⌘K</kbd><span>Jump</span></button>
      </div>
      <p className="b-notice">Every page shown here is fictional unless you upload your own.</p>
    </footer>
  );
});
