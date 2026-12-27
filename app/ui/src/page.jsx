/* What this copy of the pages was told by its index.html. make_static.py fills these in, and a server leaves them out. */
const told = name => (typeof document === "undefined" ? "" : document.querySelector(`meta[name=yathavat-${name}]`)?.content || "");
export const PICTURES = told("pictures"), NOTEBOOK = told("notebook");
export const TryIt = ({ say = "Check your own page with Patram on a free Kaggle GPU", fallback = null }) => (NOTEBOOK ? <a className="b-tryit" href={NOTEBOOK} target="_blank" rel="noreferrer">{say}</a> : fallback);
