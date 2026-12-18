"use client";

import { Select } from "@/components/ui/select";
import { LIMITS, WEIGHTS, type TextCase, type TypeStyle } from "@/lib/brand-style";

const CASES: { value: TextCase; label: string; title: string }[] = [
  { value: "none", label: "Aa", title: "As typed" },
  { value: "upper", label: "AA", title: "Uppercase" },
  { value: "lower", label: "aa", title: "Lowercase" },
];

/** Weight, italic, case and letter spacing for one font role. */
export function TypeControls({
  value,
  onChange,
  weights,
  ital,
  withCase,
  compact,
  label,
}: {
  value: TypeStyle;
  /** Receives only the changed fields. */
  onChange: (patch: Partial<TypeStyle>) => void;
  weights: number[];
  /** Whether the font has real italics (otherwise the browser slants it). */
  ital: boolean;
  withCase?: boolean;
  /** Hide letter spacing (for tight spots like the font cards). */
  compact?: boolean;
  label: string;
}) {
  const options = WEIGHTS.filter((w) => weights.includes(w.value)).map((w) => ({ value: String(w.value), label: w.label }));
  const weight = options.some((o) => o.value === String(value.weight))
    ? String(value.weight)
    : (options.find((o) => o.value === "400") ?? options[0])?.value;
  const toggle =
    "flex h-8 min-w-8 cursor-pointer items-center justify-center border border-line px-2 text-xs aria-pressed:border-brand aria-pressed:bg-surface";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className={`${compact ? "min-w-0 flex-1" : "w-32"} [&_button.field]:h-8 [&_button.field]:text-xs`}>
        <Select value={weight ?? "400"} onChange={(v) => onChange({ weight: Number(v) })} options={options} />
      </div>
      <button
        type="button"
        aria-pressed={value.weight >= 700}
        aria-label={`Bold ${label.toLowerCase()}`}
        title="Bold"
        onClick={() => onChange({ weight: value.weight >= 700 ? 400 : (weights.find((w) => w >= 700) ?? 700) })}
        className={`${toggle} font-bold`}>
        B
      </button>
      <button
        type="button"
        aria-pressed={value.italic}
        aria-label={`Italic ${label.toLowerCase()}`}
        title={ital ? "Italic" : "Italic (this font has no italic, so it's slanted)"}
        onClick={() => onChange({ italic: !value.italic })}
        className={`${toggle} font-serif italic`}>
        I
      </button>
      {withCase && (
        <div className="flex" role="group" aria-label={`${label} case`}>
          {CASES.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.title}
              aria-pressed={value.case === c.value}
              onClick={() => onChange({ case: c.value })}
              className={`${toggle} relative -ml-px first:ml-0 aria-pressed:z-10 focus-visible:z-20`}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {!compact && (
        <label className="flex h-8 items-center gap-2 text-xs text-muted" title="Letter spacing">
          <span aria-hidden="true">↔</span>
          <span className="sr-only">{label} letter spacing</span>
          <input
            type="range"
            min={LIMITS.tracking[0] * 100}
            max={LIMITS.tracking[1] * 100}
            step={1}
            value={Math.round(value.tracking * 100)}
            onChange={(e) => onChange({ tracking: Number(e.target.value) / 100 })}
            className="w-20 accent-[var(--color-brand)]"
          />
        </label>
      )}
    </div>
  );
}
