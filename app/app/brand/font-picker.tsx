"use client";

import { useEffect, useState } from "react";
import { Loader } from "@/components/brand/loader";
import { familyFromGoogleUrl, fontStack, googleFontsHref, POPULAR_FONTS, type GoogleFont } from "@/lib/fonts";

/**
 * Loads Google Fonts stylesheets for previews. Added to <head> from an effect
 * rather than as a React-managed stylesheet: those suspend rendering until
 * they load, which would swap the page for its loading state (and lose the
 * scroll position) every time a new font is picked.
 */
export function FontStyles({ fonts, italic = [] }: { fonts: (GoogleFont | null | undefined)[]; italic?: string[] }) {
  const href = googleFontsHref(fonts, italic);
  useEffect(() => {
    if (!href || document.querySelector(`link[data-font-preview][href="${CSS.escape(href)}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.fontPreview = "";
    document.head.appendChild(link);
  }, [href]);
  return null;
}

type Result = { fonts?: GoogleFont[]; error?: string };

/** One font role as a compact card: sample, family, "Change" (opens the search) and style controls. */
export function FontCard({
  label,
  value,
  defaultLabel,
  stack,
  sampleStyle,
  open,
  onToggle,
  controls,
  children,
}: {
  label: string;
  value: GoogleFont | null;
  defaultLabel: string;
  stack: string;
  sampleStyle?: React.CSSProperties;
  open: boolean;
  onToggle: () => void;
  controls: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 border p-3 ${open ? "border-brand bg-surface" : "border-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{label}</span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={controls}
          className="cursor-pointer text-xs font-medium text-accent hover:underline">
          {open ? "Close" : "Change font"}
        </button>
      </div>
      <div className="flex min-w-0 items-baseline gap-3">
        <span className="text-3xl leading-none" style={{ fontFamily: stack, ...sampleStyle }} aria-hidden="true">
          Aa
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{value ? value.family : defaultLabel}</span>
          <span className="text-[11px] text-muted">{value ? "Google Fonts" : "Default"}</span>
        </span>
      </div>
      {children}
    </div>
  );
}

/**
 * Search for one role: popular picks, Google Fonts search, or a pasted
 * Google Fonts link (picked straight away when it matches).
 */
export function FontSearch({
  id,
  label,
  value,
  onChange,
  onClose,
}: {
  id: string;
  label: string;
  value: GoogleFont | null;
  onChange: (font: GoogleFont | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = familyFromGoogleUrl(query) ?? query.trim();
    if (!q) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/fonts?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const body = (await res.json()) as Result;
        setResult(res.ok ? body : { error: body.error ?? "Search isn't available right now." });
        const exact = familyFromGoogleUrl(query) && body.fonts?.find((f) => f.family.toLowerCase() === q.toLowerCase());
        if (exact) {
          onChange(exact);
          onClose();
        }
      } catch {
        if (!ctrl.signal.aborted) setResult({ error: "Search isn't available right now." });
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, onChange, onClose]);

  const choose = (font: GoogleFont | null) => {
    onChange(font);
    onClose();
  };
  const shown = query.trim() ? (result?.fonts ?? []) : POPULAR_FONTS;

  return (
    <div id={id} className="flex flex-col gap-3 border border-brand bg-surface p-3">
      <FontStyles fonts={shown} />
      <div className="flex items-center gap-2">
        <input
          className="field flex-1 bg-background"
          placeholder="Search Google Fonts, or paste a Google Fonts link"
          aria-label={`Search Google Fonts for ${label.toLowerCase()}`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setResult(null);
          }}
          autoFocus
        />
        {searching && <Loader className="text-[7px] text-foreground" label="Searching" />}
      </div>
      {result?.error ? (
        <p className="text-xs">{result.error}</p>
      ) : query.trim() && !searching && shown.length === 0 ? (
        <p className="text-xs text-muted">No Google Font by that name.</p>
      ) : (
        <ul
          className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 xl:grid-cols-5"
          role="list"
          aria-label={query.trim() ? "Results" : "Popular"}>
          {shown.map((f) => (
            <li key={f.family}>
              <button
                type="button"
                onClick={() => choose(f)}
                aria-pressed={value?.family === f.family}
                className="flex w-full cursor-pointer flex-col items-start bg-background px-3 py-2 text-left hover:bg-surface aria-pressed:bg-surface aria-pressed:outline-1 aria-pressed:-outline-offset-1 aria-pressed:outline-brand">
                <span className="w-full truncate text-base" style={{ fontFamily: fontStack(f.family, f.category) }}>
                  {f.family}
                </span>
                <span className="text-[11px] text-muted">{f.category}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <button type="button" className="btn btn-secondary h-8 bg-background px-3 text-xs" onClick={() => choose(null)} disabled={!value}>
          Use default
        </button>
        <a href="https://fonts.google.com/" target="_blank" rel="noreferrer" className="text-accent underline">
          Browse Google Fonts
        </a>
      </div>
    </div>
  );
}
