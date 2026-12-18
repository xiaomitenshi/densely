"use client";

import { Select } from "@/components/ui/select";
import { ILLUSTRATION_COUNTS, ILLUSTRATION_STYLES, type IllustrationStyle } from "@/lib/blog";

/** Small glyphs hinting at each style, from the brand primitives. */
const GLYPHS: Record<IllustrationStyle, React.ReactNode> = {
  characters: (
    <>
      <circle cx="8" cy="5" r="2.5" />
      <path d="M3.5 14c0-3 2-4.5 4.5-4.5s4.5 1.5 4.5 4.5" />
    </>
  ),
  characters_3d: (
    <>
      <circle cx="8" cy="5.5" r="3" />
      <path d="M6.6 4.4a1.6 1.6 0 0 1 1.6-.9" />
      <rect x="4" y="10" width="8" height="4.5" rx="2.2" />
    </>
  ),
  flat: (
    <>
      <rect x="2.5" y="6.5" width="7" height="7" />
      <circle cx="11" cy="5" r="2.5" />
    </>
  ),
  isometric: <path d="M8 2 13.5 5v6L8 14l-5.5-3V5L8 2Zm0 6 5.5-3M8 8v6M8 8 2.5 5" />,
  hand_drawn: <path d="M2 11c1.5-3 3-4.5 4.2-2.8 1 1.5 1.8 2.6 3.3.2C11 6 12.5 4 14 5" />,
  abstract: (
    <>
      <circle cx="6" cy="7" r="3.5" />
      <rect x="8" y="8" width="5.5" height="5.5" />
    </>
  ),
};

export function IllustrationOptions({
  style,
  count,
  onStyle,
  onCount,
  disabled,
  idPrefix,
}: {
  style: string;
  count: string;
  onStyle: (v: IllustrationStyle) => void;
  onCount: (v: string) => void;
  disabled?: boolean;
  idPrefix: string;
}) {
  const off = count === "0";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-count`} className="label">
          Illustrations
        </label>
        <Select id={`${idPrefix}-count`} value={count} onChange={onCount} options={ILLUSTRATION_COUNTS} />
      </div>
      <fieldset className="flex flex-col gap-1.5" disabled={disabled || off}>
        <legend className="label mb-1.5">Illustration style</legend>
        <div className={`grid grid-cols-2 gap-1.5 ${off ? "opacity-50" : ""}`}>
          {ILLUSTRATION_STYLES.map((s) => (
            <label
              key={s.value}
              className="flex cursor-pointer items-start gap-2 border border-line bg-background p-2 text-left has-checked:border-brand has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed"
            >
              <input type="radio" name={`${idPrefix}-style`} value={s.value} checked={style === s.value} onChange={() => onStyle(s.value)} className="sr-only" />
              <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                {GLYPHS[s.value]}
              </svg>
              <span className="flex min-w-0 flex-col">
                <span className="text-xs font-medium">{s.label}</span>
                <span className="text-[11px] leading-snug text-muted">{s.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
