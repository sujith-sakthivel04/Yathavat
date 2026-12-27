/* Brings a page that real Patram read on Kaggle back to this desk, for the review, the record and the spreadsheet. */
import { TryIt } from "../page.jsx";

export default function Bring({ desk, onOpen }) {
  const take = list => { if (list[0]) desk.openResult(list[0], onOpen); }, grab = e => { take([...e.target.files]); e.target.value = ""; };
  return (
    <div className="d-own d-bring"><h3>Check your own page</h3>
      <ol><li><TryIt say="Run Patram on Kaggle’s free GPU" fallback="Run our Kaggle notebook" /></li><li>Download <b>yathavat-result.json</b> from its Output</li><li>Open it here to review and export</li></ol>
      <label className="u-well d-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take([...e.dataTransfer.files]); }}><input type="file" accept=".json,application/json" onChange={grab} /><span>Open a Kaggle result</span><small>It stays in this browser</small></label></div>
  );
}
