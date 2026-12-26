/* Lets a person show where the value is when its label can't be found. */
import { useRef, useState } from "react";
import { Fx } from "../lib.jsx";

export default function DrawBox({ src, size, onBox }) {
  const [box, setBox] = useState(null), from = useRef(null);
  const at = e => { const b = e.currentTarget.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * size[0], (e.clientY - b.top) / b.height * size[1]]; };
  const move = e => { if (!from.current) return; const [x, y] = at(e), [u, v] = from.current; setBox([Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)].map(Math.round)); };
  return <div><p>Yathavat couldn’t find this field from its label. Drag a box around the value.</p>
    <div className="u-draw" onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); }} onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
      <img src={src} alt="The page that was checked" draggable={false} /><svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true">{box && <rect x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} />}</svg></div>
    <button className="u-key send" disabled={!box || box[2] - box[0] < 8 || box[3] - box[1] < 6} onClick={() => onBox(box)}><Fx />Check this box</button></div>;
}
