/* Prints a typed name on six forms and reports what Patram read on each. */
import { useEffect, useRef, useState } from "react";
import { byStandin } from "../data/standin.js";
import { Fx } from "../lib.jsx";
import { progress } from "./useServer.js";

export default function LiveName({ api, onForms, standin }) {
  const who = standin ? "The stand-in" : "Patram", say = t => (standin && typeof t === "string" ? byStandin(t) : t);
  const [name, setName] = useState("Rakhit Sharma"), [said, setSaid] = useState(""), [busy, setBusy] = useState(false), turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []);
  const run = async e => {
    e.preventDefault();
    const mine = ++turn.current;
    setBusy(true); setSaid("Printing six forms.");
    try {
      const end = await api.follow(await api.call("name-test", { json: { name } }), j => {
        const read = j.forms.filter(f => f.state === "done").length, off = j.forms.filter(f => f.result === "changed").length;
        onForms(j); setSaid(progress(j) || (read < 6 ? `${who} has read ${read} of 6 forms.` : `${who} changed the name on ${off} of 6 forms.`));
      }, () => mine !== turn.current);
      if (end?.state === "failed") setSaid(say(end.error));
    } catch (x) { setSaid(say(x.message)); }
    setBusy(false);
  };
  return <form className="u-live" onSubmit={run}><label><span className="u-lab" role="status">{said || `${standin ? "Stand-in test (not Patram)" : "Live Patram"}: print a name on six forms`}</span><input className="u-well u-val" value={name} maxLength={40} required spellCheck={false} autoComplete="off" onChange={e => setName(e.target.value)} /></label>
    <button className="u-key send" disabled={busy}><Fx />Run the test</button></form>;
}
