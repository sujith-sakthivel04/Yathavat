/* A running or finished Yathavat check: the reads, the decision, and the printed value with the doubtful place marked. */
import { useEffect, useRef, useState } from "react";
import { byStandin } from "../data/standin.js";
import { VERDICT, plural } from "../lib.jsx";
import DrawBox from "./DrawBox.jsx";
import { progress } from "./useServer.js";

export default function LiveCheck({ api, start, onAgain, standin }) {
  const who = standin ? "The stand-in" : "Patram", say = t => (standin && typeof t === "string" ? byStandin(t) : t);
  const [job, setJob] = useState(null), [fault, setFault] = useState(""), top = useRef(null);
  useEffect(() => {
    let gone = false;
    setJob(null); setFault(""); top.current?.scrollIntoView({ block: "nearest" });
    start().then(j => api.follow(j, setJob, () => gone)).catch(e => { if (!gone) setFault(e.message); });
    return () => { gone = true; };
  }, [start, api.follow]);
  const r = job?.state === "done" ? job.result : null, over = !!fault || ["failed", "stopped"].includes(job?.state), src = n => api.image(`jobs/${job.id}/images/${n}`);
  return (
    <section className="u-plate" ref={top} aria-label="Yathavat check"><header><h2>{r ? r.field : over ? "The check stopped" : "Yathavat is checking"}</h2>{standin && <span className="u-from">Stand-in answer, fake</span>}{r && <span className={"u-tag " + r.outcome}>{VERDICT[r.outcome] || "Read failed"}</span>}</header>
      {over ? <p className="u-note fault">{say(fault || job?.error) || "The check was stopped. Run it again."}</p> : null}
      {!r && !over && <p className="u-dim" role="status">{(job && progress(job)) || `${who} is reading the page. Then a separate OCR reader checks the same spot.`}</p>}
      {r && <div className="u-found"><div><span className="u-lab">{r.outcome === "accept" ? "Accepted value" : `${who}’s answer, not accepted`}</span><p className="u-val u-answer">{(r.outcome === "accept" ? r.value : r.answer) || "(nothing)"}</p></div>
        {r.crop && <div className="u-crop"><img src={src("crop")} alt="The printed value, enlarged" />{r.doubt && <i style={{ left: r.doubt[0] * 100 + "%", width: (r.doubt[1] - r.doubt[0]) * 100 + "%" }} />}</div>}
        {r.doubt_text && <p className="u-note mismatch">{say(r.doubt_text)}</p>}
        <dl className="u-spec">{r.checks.map(c => [<dt key={c.name}>{say(c.name)}</dt>, <dd key={c.name + "v"} className={c.ok === null ? "" : c.ok ? "exact" : "mismatch"}>{say(c.text)}</dd>])}</dl>
        {!r.checks.some(c => c.ok === false) && r.outcome !== "accept" && r.reasons.length > 0 && <p className="u-dim">{r.reasons.map(say).join(". ")}</p>}
        <p className="u-dim">{plural(r.calls, standin ? "stand-in read" : "Patram read")}, {Math.round(r.seconds)} seconds.{r.drawn ? " A person drew the box, so this is kept out of our scores." : ""}</p>
        {onAgain && !r.drawn && r.location !== "found" && r.outcome !== "job_error" && <DrawBox src={src("page_seen")} size={r.size} onBox={box => onAgain(() => api.call(`jobs/${job.id}/box`, { json: { box } }))} />}</div>}
      {!r && !over && job?.reads && <ol className="u-readlist">{job.reads.map((x, i) => <li key={i}><span className="u-lab">{who}, whole page</span><span className="u-val">{x.state === "reading" ? "reading" : x.state === "failed" ? "read failed" : x.raw || "(empty)"}</span></li>)}</ol>}
    </section>
  );
}
