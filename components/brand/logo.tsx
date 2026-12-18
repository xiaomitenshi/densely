import Link from "next/link";

/**
 * The Zensely mark, redrawn from public/favicon*.svg and cropped tight.
 * The circle and shadow colors follow the color scheme: pink in light mode,
 * white in dark mode, matching the two favicon files.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="37 30 304 297" className={className} aria-hidden="true">
      <defs>
        <clipPath id="zensely-mark-circle">
          <circle cx="170.2" cy="193.64" r="132.7" />
        </clipPath>
      </defs>
      <circle cx="170.2" cy="193.64" r="132.7" fill="var(--logo-circle)" />
      <rect x="120.2" y="61" width="188.8" height="194.7" fill="var(--logo-shadow)" clipPath="url(#zensely-mark-circle)" />
      <rect x="151.8" y="30.5" width="188.8" height="194.7" fill="var(--brand)" />
    </svg>
  );
}

/** The wordmark; links to the landing page unless `href` says otherwise (the app shell links to /app). */
export function Logo({ className = "", href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Zensely home"
      className={`inline-flex w-fit cursor-pointer items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand ${className}`}>
      <LogoMark className="size-7" />
      <span className="text-xl font-bold tracking-tighter">zensely.</span>
    </Link>
  );
}
