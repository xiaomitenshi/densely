"use client";

import type { Mode, Palette } from "@/lib/palette";

type Key = "bg" | "text";

/**
 * Light and dark side by side: each card previews its palette, takes a
 * background and text override, and picks which mode the editors preview.
 */
export function ColorsPanel({
  palettes,
  overrides,
  site,
  mode,
  onMode,
  onColor,
}: {
  palettes: Record<Mode, Palette>;
  overrides: Record<Mode, Record<Key, string | null>>;
  /** The mode the website's own colors fill; null when there's no brand kit. */
  site: Mode | null;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onColor: (mode: Mode, key: Key, value: string | null) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {(["light", "dark"] as const).map((m) => {
        const p = palettes[m];
        const custom = !!(overrides[m].bg || overrides[m].text);
        const source = custom ? "Custom" : site === m ? "From your website" : "Derived from your brand color";
        const active = mode === m;
        return (
          <div key={m} className={`flex flex-col border ${active ? "border-brand" : "border-line"}`}>
            <button
              type="button"
              onClick={() => onMode(m)}
              aria-pressed={active}
              title={active ? "Previewing this mode" : "Preview this mode"}
              className="flex cursor-pointer flex-col gap-3 p-4 text-left"
              style={{ background: p.bg, color: p.text }}>
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <ModeGlyph dark={m === "dark"} />
                {m === "light" ? "Light mode" : "Dark mode"}
                {active && <span className="ml-auto text-[10px] font-normal opacity-70">Previewing</span>}
              </span>
              <span className="text-lg leading-tight font-semibold tracking-tight">Aa · A headline</span>
              <span className="flex items-center gap-2 text-xs opacity-80">
                <span className="size-2.5 rounded-full" style={{ background: p.accent }} aria-hidden="true" />
                <span style={{ color: p.accent }} className="font-medium underline">
                  A link
                </span>
              </span>
            </button>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-3 py-2.5">
              {(["bg", "text"] as const).map((key) => (
                <label key={key} className="flex items-center gap-2 text-xs">
                  <span className="relative size-6 border border-line" style={{ background: p[key] }}>
                    <input
                      type="color"
                      value={p[key]}
                      onChange={(e) => onColor(m, key, e.target.value)}
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      aria-label={`${m === "light" ? "Light" : "Dark"} mode ${key === "bg" ? "background" : "text"} color`}
                    />
                  </span>
                  <span>{key === "bg" ? "Background" : "Text"}</span>
                  <span className="font-mono text-[11px] text-muted uppercase">{p[key]}</span>
                  {overrides[m][key] && (
                    <button type="button" className="cursor-pointer text-muted underline hover:text-foreground" onClick={() => onColor(m, key, null)}>
                      Reset
                    </button>
                  )}
                </label>
              ))}
              <span className="ml-auto text-[11px] text-muted">{source}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Light / Dark switch for the previews. */
export function ModeSwitch({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <div className="flex border border-line bg-background" role="group" aria-label="Preview mode">
      {(["light", "dark"] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onMode(m)}
          className="flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs aria-pressed:bg-foreground aria-pressed:font-medium aria-pressed:text-background">
          <ModeGlyph dark={m === "dark"} />
          {m === "light" ? "Light" : "Dark"}
        </button>
      ))}
    </div>
  );
}

export function ModeGlyph({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
      {dark ? (
        <path d="M10.5 2.5a6 6 0 1 0 3 9.5A5 5 0 0 1 10.5 2.5Z" fill="currentColor" />
      ) : (
        <>
          <circle cx="8" cy="8" r="3" fill="currentColor" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" stroke="currentColor" strokeWidth="1.3" />
        </>
      )}
    </svg>
  );
}
