/* A typesetter's vernier frame behind the seam between the words and the instrument. Decoration only, and still unless the page scrolls. */
import { m, useReducedMotion, useTransform } from "framer-motion";
import { memo } from "react";
import { useScrolled } from "../lib.jsx";

const ticks = Array.from({ length: 31 }, (_, i) => i * 3).flatMap(deg => [deg, deg + 180]);
const at = (deg, r) => `${(500 + r * Math.cos(deg * Math.PI / 180)).toFixed(1)} ${(500 - r * Math.sin(deg * Math.PI / 180)).toFixed(1)}`;

export default memo(function Backdrop() {
  const still = useReducedMotion(), y = useTransform(useScrolled(), [0, 1], [-10, 10]);
  return (
    <>
    <div className="b-lamp" aria-hidden="true" />
    <div className="b-reticle" aria-hidden="true">
      <m.svg viewBox="0 0 1000 1000" style={still ? undefined : { y }}>
        <path className="hair" d="M0 500H1000M500 0V1000M0 250H180M820 750H1000M250 0V140M750 860V1000" />
        <path className="brass" d={`M${at(0, 360)}A360 360 0 0 0 ${at(90, 360)}M${at(180, 360)}A360 360 0 0 0 ${at(270, 360)}`} />
        <path className="brass" d={ticks.map(d => `M${at(d, 360)}L${at(d, d % 45 ? 372 : 388)}`).join("")} />
        {[0, 45, 90].map(d => <text key={d} className="deg" x={at(d, 414).split(" ")[0]} y={at(d, 414).split(" ")[1]} textAnchor="middle">{d}°</text>)}
        <text className="letter" x="300" y="470" textAnchor="middle">य</text><text className="letter" x="690" y="760" textAnchor="middle">थ</text>
      </m.svg>
    </div>
    </>
  );
});
