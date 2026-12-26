/* Our own printmaker marks: 1.25px hairlines with square ends on a 16-unit grid. Each grade and verdict has its own shape, so none relies on colour. */
const mark = d => function Mark({ size = 16, className }) {
  return <svg className={"b-ico" + (className ? " " + className : "")} width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="square" aria-hidden="true"><path d={d} /></svg>;
};
/* Yathavat's own mark: a registration frame with crop ticks at its notched corners, two caliper jaws set a little off each other, and the proof point between them.
   static/favicon.svg draws the same shapes. */
export const LOGO = { frame: "M7 4H25V7H28V25H25V28H7V25H4V7H7Z", ticks: ["M1 7H4M7 1V4", "M31 7H28M25 1V4", "M31 25H28M25 31V28", "M1 25H4M7 31V28"], jaws: "M10 9V21M22 11V23", point: "M16 12L20 16L16 20L12 16Z" };
export const Logo = ({ size = 26 }) => (
  <svg className="b-mark" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d={LOGO.frame} /><path d={LOGO.jaws} />{LOGO.ticks.map((d, i) => <path key={i} className={"tick t" + i} d={d} />)}<path className="point" d={LOGO.point} />
  </svg>
);
export const Crop = mark("M4 1v11h11M1 4h11v11");
export const Caliper = mark("M3 2v12M13 2v12M3 5h3M10 5h3M3 11h3M10 11h3M8 5v6");
export const Loupe = mark("M2 2h9v9H2zM5 6h3M11 11l4 4");
export const Stamp = mark("M6 2h4v4l3 3v2H3V9l3-3zM2 14h12");
export const Plumb = mark("M5 1h6M8 1v8M5 9h6l-3 6z");
export const Exact = mark("M3 6h10M3 10h10");
export const Alike = mark("M2 6l3-2 3 2 3-2 3 2M2 11l3-2 3 2 3-2 3 2");
export const Differs = mark("M3 6h10M3 10h10M11 2L5 14");
export const Sun = mark("M5.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5L13 13M13 3l-1.5 1.5M4.5 11.5L3 13");       // a sun behind its aperture
export const Lamp = mark("M7 2a5 5 0 1 0 6 6 4 4 0 0 1-6-6zM3 15h10");       // a crescent over a lamp foot
export const Lock = mark("M4 7h8v7H4zM6 7V3h4v4");
export const Pending = mark("M8 2v3M8 11v3M2 8h3M11 8h3");
export const Arrow = mark("M2 8h11M9 4l4 4-4 4");
export const Target = mark("M8 1v4M8 11v4M1 8h4M11 8h4M7 8h2");
export const Slip = mark("M3 1h7l3 3v11H3zM6 8h4M6 11h4");
export const Page = mark("M3 1h10v14H3zM6 5h4M6 8h4M6 11h2");
export const Frame = mark("M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4M5 8h6");
export const SoundOn = mark("M2 6h3l4-3v10l-4-3H2zM12 6v4M14 4v8");
export const SoundOff = mark("M2 6h3l4-3v10l-4-3H2zM11 6l4 4M15 6l-4 4");
