/* The camera, with a hint that changes as you move. Nothing leaves the browser until the photo is taken. */
import { useEffect, useRef, useState } from "react";
import { Fx } from "../lib.jsx";
import { grey, hint, look } from "./camera.js";

export default function Camera({ onShot, onClose }) {
  const box = useRef(null), video = useRef(null), [says, setSays] = useState(["Starting the camera.", false]), [fault, setFault] = useState("");
  useEffect(() => {
    let stream, timer, before = null, gone = false;
    const canvas = document.createElement("canvas"), W = canvas.width = 480, H = canvas.height = 360, g = canvas.getContext("2d", { willReadFrequently: true });
    box.current.showModal();
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } } }).then(s => {
      if (gone) return s.getTracks().forEach(t => t.stop());
      stream = s; video.current.srcObject = s; video.current.play().catch(() => {});
      timer = setInterval(() => {
        const v = video.current;
        if (!v?.videoWidth) return;
        g.drawImage(v, (v.videoWidth - W) / 2, (v.videoHeight - H) / 2, W, H, 0, 0, W, H);          // the middle, at full size, so blur isn't hidden by shrinking
        const now = grey(g.getImageData(0, 0, W, H).data);
        setSays(hint(look(now, W, before))); before = now;
      }, 400);
    }).catch(e => { if (!gone) setFault(e.name === "NotAllowedError" ? "The browser didn’t allow the camera. Allow it for this page, or choose a photo instead." : "No camera could be opened. Choose a photo instead."); });
    return () => { gone = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  const shoot = () => {
    const v = video.current, c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob(b => onShot(new File([b], "Camera photo.jpg", { type: "image/jpeg" })), "image/jpeg", .95);
  };
  return (
    <dialog ref={box} className="d-camBox" aria-label="Take a photo of the page" onCancel={e => { e.preventDefault(); onClose(); }}>
      {fault ? <p className="u-note fault" role="alert">{fault}</p> : <><div className="d-view"><video ref={video} muted playsInline /></div>
        <p className={"d-hint " + (says[1] ? "exact" : "confusable")} role="status">{says[0]}</p>
        <p className="u-lab">These hints are a quick guide. The photo is checked properly after you take it.</p></>}
      <div className="b-actions">{!fault && <button className="u-key primary" disabled={says[0].startsWith("Starting")} onClick={shoot}><Fx />Take the photo</button>}<button className="u-key ghost" onClick={onClose}><Fx />Close</button></div>
    </dialog>
  );
}
