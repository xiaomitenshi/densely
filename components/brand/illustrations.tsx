/**
 * Abstract, generated illustrations built only from the brand primitives:
 * violet squares (structure), pink circles (accents/people), and neutral marks
 * drawn in `currentColor`, so the parent's text color sets the neutral tone
 * (e.g. `text-white` on the dark login panel, `text-foreground` elsewhere).
 * Flat, no gradients, deterministic, so they are safe to server-render.
 * The large animated wave field lives in `wave-field.tsx` (canvas).
 *
 * `Orbits`, `Stack` and `Density` take `animated` for a CSS-only loop. Motion
 * runs under `motion-safe` only, so reduced-motion users see the still frame.
 */

type Props = { className?: string };
type AnimatedProps = Props & { animated?: boolean };

/** Scale/rotate an SVG element around its own center. */
const SELF_CENTER = { transformBox: "fill-box", transformOrigin: "center" } as const;
/** Rotate an SVG element around the 200×200 viewBox center. */
const VIEW_CENTER = { transformBox: "view-box", transformOrigin: "100px 100px" } as const;

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ----------------------------------------------------------------------------
 * Orbits: concentric rings of fine dots with a few bodies in orbit.
 * ------------------------------------------------------------------------- */
const ORBIT_DOTS = [26, 46, 66, 86].flatMap((r, ring) => {
  const k = Math.round((2 * Math.PI * r) / 9);
  return Array.from({ length: k }, (_, i) => {
    const t = (i / k) * Math.PI * 2 + ring * 0.4;
    return { x: r2(100 + r * Math.cos(t)), y: r2(100 + r * Math.sin(t)) };
  });
});

export function Orbits({ className = "", animated = false }: AnimatedProps) {
  const at = (r: number, deg: number) => ({
    x: r2(100 + r * Math.cos((deg * Math.PI) / 180)),
    y: r2(100 + r * Math.sin((deg * Math.PI) / 180)),
  });
  const p1 = at(46, -35);
  const p2 = at(66, 140);
  const p3 = at(86, 20);
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      {ORBIT_DOTS.map(({ x, y }) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={1.3} fill="currentColor" fillOpacity={0.35} />
      ))}
      <circle cx="100" cy="100" r="12" fill="var(--blush)"
        className={animated ? "motion-safe:animate-beat" : undefined} style={SELF_CENTER} />
      {/* each body orbits at its own speed; the middle ring runs backwards */}
      <g className={animated ? "motion-safe:animate-orbit" : undefined}
        style={{ ...VIEW_CENTER, animationDuration: "10s" }}>
        <circle cx={p1.x} cy={p1.y} r="6" fill="var(--blush)" />
      </g>
      <g className={animated ? "motion-safe:animate-orbit" : undefined}
        style={{ ...VIEW_CENTER, animationDuration: "16s", animationDirection: "reverse" }}>
        <rect x={p2.x - 6} y={p2.y - 6} width="12" height="12" fill="var(--brand)" />
      </g>
      <g className={animated ? "motion-safe:animate-orbit" : undefined}
        style={{ ...VIEW_CENTER, animationDuration: "24s" }}>
        <circle cx={p3.x} cy={p3.y} r="3.5" fill="currentColor" />
      </g>
    </svg>
  );
}

/* ----------------------------------------------------------------------------
 * Stack: squares layered up and to the right, each casting the brand's
 * down-left block. The top layer is violet with a pink marker.
 * ------------------------------------------------------------------------- */
export function Stack({ className = "", animated = false }: AnimatedProps) {
  const layers = [
    { x: 38, y: 92 },
    { x: 64, y: 66 },
    { x: 90, y: 40 },
  ];
  const s = 72;
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      {layers.map(({ x, y }, i) => {
        const top = i === layers.length - 1;
        return (
          <g key={i}>
            {/* the block stays put; the layer lifts away from it */}
            <rect x={x - 8} y={y + 8} width={s} height={s} fill="currentColor" fillOpacity={0.12} />
            <g className={animated ? "motion-safe:animate-lift" : undefined}
              style={{ "--lift": `${3 + i * 3}px`, animationDelay: `${i * 0.25}s` } as React.CSSProperties}>
              <rect x={x} y={y} width={s} height={s}
                fill={top ? "var(--brand)" : "var(--panel, transparent)"}
                stroke={top ? "none" : "currentColor"} strokeOpacity={0.45} strokeWidth="1.5" />
              {top && <circle cx={x + s} cy={y} r="7" fill="var(--blush)" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/* ----------------------------------------------------------------------------
 * Density: a square grid whose cells grow toward one corner, like a halftone
 * ramp built from squares. A pink circle marks the densest corner.
 * ------------------------------------------------------------------------- */
const DENSITY_N = 11;
const DENSITY_CELL = 160 / DENSITY_N;
const DENSITY_CELLS = Array.from({ length: DENSITY_N * DENSITY_N }, (_, k) => {
  const i = k % DENSITY_N;
  const j = Math.floor(k / DENSITY_N);
  const t = (i + (DENSITY_N - 1 - j)) / (2 * (DENSITY_N - 1));
  const s = Math.pow(t, 1.6) * DENSITY_CELL * 0.86;
  return { x: 20 + (i + 0.5) * DENSITY_CELL, y: 20 + (j + 0.5) * DENSITY_CELL, s, diag: i + (DENSITY_N - 1 - j) };
}).filter((c) => c.s > 0.8);

export function Density({ className = "", animated = false }: AnimatedProps) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      {/* a ripple travels along the diagonal, from the sparse corner to the dense one */}
      {DENSITY_CELLS.map(({ x, y, s, diag }) => (
        <rect key={`${x}-${y}`} x={r2(x - s / 2)} y={r2(y - s / 2)} width={r2(s)} height={r2(s)}
          fill={s > DENSITY_CELL * 0.5 ? "var(--brand)" : "currentColor"}
          fillOpacity={s > DENSITY_CELL * 0.5 ? 1 : 0.4}
          className={animated ? "motion-safe:animate-ripple" : undefined}
          style={{ ...SELF_CENTER, animationDelay: `${r2((diag / (2 * (DENSITY_N - 1))) * 3)}s` }} />
      ))}
      <circle cx={180} cy={20} r="9" fill="var(--blush)"
        className={animated ? "motion-safe:animate-beat" : undefined}
        style={{ ...SELF_CENTER, animationDelay: "1.8s" }} />
    </svg>
  );
}
