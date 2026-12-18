/**
 * Loading mark from the C2C glyph: two people (circles) trading places. The
 * pink dot passes in front, the other behind, then they swap back. Sized by
 * font size (1em dots); the second dot uses currentColor, so it reads on
 * buttons and in dark mode. Reduced motion: a gentle fade instead.
 */
export function Loader({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <>
      <span className={`swap-loader ${className}`} aria-hidden="true" />
      {label && (
        <span role="status" className="sr-only">
          {label}
        </span>
      )}
    </>
  );
}

/** Centered loader for page-level Suspense fallbacks. */
export function PageLoader({ className = "h-96", label = "Loading" }: { className?: string; label?: string }) {
  return (
    <div className={`flex items-center justify-center border border-line bg-background ${className}`}>
      <Loader label={label} className="text-[14px] text-foreground" />
    </div>
  );
}

/**
 * A panel shaped like the real one while it loads: the same header (title,
 * optional note) with the loader in the body. Give `label` to one skeleton
 * per page so screen readers hear "loading" once.
 */
export function PanelSkeleton({
  title,
  note,
  label,
  className = "h-48",
  dark = false,
}: {
  title?: string;
  note?: string;
  label?: string;
  /** Body height. */
  className?: string;
  /** Always-dark surface (the dashboard hero). */
  dark?: boolean;
}) {
  return (
    <section className={`flex flex-col border border-line ${dark ? "bg-[#0b0a10] text-white" : "bg-background"}`} aria-busy="true">
      {title && (
        <header className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {note && <p className="text-xs text-muted">{note}</p>}
        </header>
      )}
      <div className={`flex items-center justify-center ${className}`}>
        <Loader label={label} className={`text-[12px] ${dark ? "text-white" : "text-foreground"}`} />
      </div>
    </section>
  );
}
