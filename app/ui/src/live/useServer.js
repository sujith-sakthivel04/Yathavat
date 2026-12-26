/* The connection to a Yathavat server with live Patram. Without one, nothing here sends a request. */
import { useCallback, useEffect, useState } from "react";
import { plural } from "../lib.jsx";

const nap = ms => new Promise(r => setTimeout(r, ms));

export function useServer(server, accessKey) {
  const [status, setStatus] = useState(null), on = server !== null && server !== undefined, base = on ? (server ? server.replace(/\/*$/, "/") : "") : "";
  const image = useCallback(path => `${base}api/${path}${accessKey ? "?key=" + encodeURIComponent(accessKey) : ""}`, [base, accessKey]);
  const call = useCallback(async (path, { json, ...options } = {}) => {
    const headers = { ...(accessKey && { "x-key": accessKey }), ...(json && { "content-type": "application/json" }) };
    let r;
    try { r = await fetch(`${base}api/${path}`, { ...options, ...(json && { method: "POST", body: JSON.stringify(json) }), headers }); } catch { throw new Error("Can’t reach the Patram server. Try again."); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "The server couldn’t handle that. Try again.");
    return data;
  }, [base, accessKey]);
  /* Follows a job until it ends. `stop()` turning true cancels it, which frees Patram for the next person. */
  const follow = useCallback(async (job, show, stop) => {
    for (let misses = 0; ;) {
      if (stop()) { call("jobs/" + job.id, { method: "DELETE" }).catch(() => {}); return null; }
      show(job);
      if (!["queued", "running"].includes(job.state)) return job;
      await nap(700);
      try { job = await call("jobs/" + job.id); misses = 0; } catch (e) { if (++misses > 5) throw e; await nap(1500); }
    }
  }, [call]);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    (async () => { while (!gone) { const s = await call("status").catch(() => null); if (gone) return; setStatus(s); if (s && s.model !== "loading") return; await nap(s ? 3000 : 15000); } })();
    return () => { gone = true; };
  }, [on, call]);
  return { status, ready: status?.model === "ready", image, call, follow };
}

export const progress = j => j.state === "queued" ? (j.ahead ? `Waiting for ${plural(j.ahead, "other request")} to finish.` : "Starting. The first read after a quiet spell can take a few minutes.") : null;
