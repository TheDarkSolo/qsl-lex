/** One result: the statement as a heading, the text, the picture and how far it can be trusted. */
export default function Finding({ id, title, text, checks, children }) {
  return (
    <section className="findings-item" aria-labelledby={id}>
      <div className="findings-text">
        <h2 id={id}>{title}</h2>
        {text}
        <p className="findings-checks">
          <strong>Checks.</strong> {checks}
        </p>
      </div>
      <div className="findings-picture">{children}</div>
    </section>
  );
}
