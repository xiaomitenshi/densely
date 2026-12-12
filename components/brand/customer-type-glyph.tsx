/** Brand primitives as glyphs: businesses are squares, people are circles. */
export function CustomerTypeGlyph({ type, className = "mb-1 h-6 w-8" }: { type: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 24" className={className} aria-hidden="true">
      {type === "b2b" && <rect x="8" y="4" width="16" height="16" fill="currentColor" />}
      {type === "b2c" && <circle cx="16" cy="12" r="8" fill="var(--blush)" />}
      {type === "c2c" && (
        <>
          <circle cx="10" cy="12" r="7" fill="var(--blush)" />
          <circle cx="22" cy="12" r="7" fill="currentColor" />
        </>
      )}
      {type === "both" && (
        <>
          <rect x="2" y="4" width="16" height="16" fill="currentColor" />
          <circle cx="22" cy="12" r="8" fill="var(--blush)" />
        </>
      )}
    </svg>
  );
}
