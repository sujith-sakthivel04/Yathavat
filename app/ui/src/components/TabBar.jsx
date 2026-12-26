/* The one-row header of tabs 02, 03 and 04. */
export default function TabBar({ title, note, children }) {
  return (
    <section className="u-bar" aria-label={title}>
      <div><h1>{title}</h1><p>{note}</p></div>
      {children}
    </section>
  );
}
