/** A path template with its parameters ({id}) set apart in the brand color. */
export function PathTemplate({ path, className }: { path: string; className?: string }) {
  // Each piece is keyed by where it starts in the path, which is unique and stable.
  const texts = path.split(/(\{[^}]*\})/);
  const pieces = texts.map((text, index) => ({
    text,
    start: texts.slice(0, index).join("").length,
  }));
  return (
    <span className={className}>
      {pieces.map(({ text, start }) =>
        text.startsWith("{") ? (
          <span key={start} className="text-brand-text">
            {text}
          </span>
        ) : (
          <span key={start}>{text}</span>
        ),
      )}
    </span>
  );
}
