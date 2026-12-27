/* The form desk: one tab with seven steps, from a page to a record. */
import { useCallback, useState } from "react";
import TabBar from "../components/TabBar.jsx";
import { Fx, Pill } from "../lib.jsx";
import CompareDocs from "./CompareDocs.jsx";
import OwnPage from "../own/OwnPage.jsx";
import FoolIt from "./FoolIt.jsx";
import FormCheck from "./FormCheck.jsx";
import RecordView from "./RecordView.jsx";
import ReviewDesk from "./ReviewDesk.jsx";
import Stack from "./Stack.jsx";
import { useDesk } from "./useDesk.js";

export const STEPS = [["form", "Check a form", "Every field gets a box: accepted, needs a person, or not printed. Click one to see what each reader saw."], ["own", "Your own page", "Bring a photo and what any AI said is printed there. The check runs on your device, and nothing is uploaded."], ["stack", "Many pages", "A whole stack or a PDF. The good pages pass, and a person looks only at the rest."], ["compare", "Compare two", "A form and a certificate, field by field. It shows the letter that differs, never which one is right."],
  ["review", "Review desk", "Values Yathavat wouldn’t accept by itself. A person confirms or rejects them, and nobody can type a new one."], ["fool", "Try to fool it", "Print a rare name, a trick or a faded page, and see what comes back."], ["record", "Record", "Every decision, in order. Change one letter and the check turns red."]];

export default function Desk({ api, standin, open, step, setStep }) {
  const desk = useDesk(api, standin), [at, setAt] = useState(null), now = STEPS.find(s => s[0] === step), waiting = desk.cases.filter(c => !desk.choices[c.id]).length;
  const onReview = useCallback(id => { setAt(id); setStep("review"); window.scrollTo(0, 0); }, [setStep]);
  const screen = (k, node) => <div hidden={step !== k}>{node}</div>;
  return (
    <>
      <TabBar title={now[1]} note={now[2]}>
        <nav className="b-views d-steps" aria-label="Form desk">{STEPS.map(([k, name]) => <button key={k} aria-pressed={k === step} onClick={() => setStep(k)}><Fx />{open && k === step && <Pill id="deskStep" on={step} className="b-viewPill" />}<span>{name}{k === "review" && waiting > 0 && <i>{waiting}</i>}</span></button>)}</nav>
      </TabBar>
      {api.status?.second === false && <p className="b-standin">The look-alike reader (Tesseract) isn’t installed on this computer, so that alarm is off here. It is on in every example.</p>}
      {screen("form", <FormCheck desk={desk} api={api} standin={standin} onReview={onReview} />)}
      {screen("own", <OwnPage open={open && step === "own"} />)}
      {screen("stack", <Stack desk={desk} api={api} standin={standin} onReview={onReview} />)}
      {screen("compare", <CompareDocs desk={desk} api={api} standin={standin} onReview={onReview} />)}
      {screen("review", <ReviewDesk desk={desk} open={open && step === "review"} at={at} setAt={setAt} />)}
      {screen("fool", <FoolIt desk={desk} api={api} standin={standin} />)}
      {screen("record", <RecordView desk={desk} api={api} />)}
    </>
  );
}
