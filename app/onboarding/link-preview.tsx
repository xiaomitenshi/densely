"use client";

import { Loader } from "@/components/brand/loader";
import { useEffect, useEffectEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { LinkSignals } from "@/lib/onboarding/suggest";

/** Shape returned by the `link-preview` Supabase Edge Function. */
export type LinkPreviewResult =
  | {
      ok: true;
      url: string;
      finalUrl: string;
      hostname: string;
      platform: { id: string; name: string } | null;
      handle: string | null;
      title: string | null;
      description: string | null;
      image: string | null;
      siteName: string | null;
      favicon: string | null;
      fetched: boolean;
      signals?: LinkSignals;
    }
  | { ok: false; error: string; hint?: string };

const DEBOUNCE_MS = 500;

/**
 * Live preview for one touchpoint. Debounces the input, calls the
 * `link-preview` Edge Function with the user's session, and renders a card.
 * Stale responses are ignored; nothing renders for an empty input.
 * `onResolved` hands each result to the parent (used for step-2 suggestions).
 */
export function LinkPreview({
  input,
  onResolved,
}: {
  input: string;
  onResolved?: (result: LinkPreviewResult) => void;
}) {
  const query = input.trim();
  const [resolved, setResolved] = useState<{ query: string; result: LinkPreviewResult | null }>({
    query: "",
    result: null,
  });

  const report = useEffectEvent((result: LinkPreviewResult) => onResolved?.(result));

  useEffect(() => {
    if (!query) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const supabase = createClient();
      if (!supabase) {
        if (!cancelled) {
          const result: LinkPreviewResult = { ok: false, error: "Supabase is not configured." };
          setResolved({ query, result });
          report(result);
        }
        return;
      }
      const { data, error } = await supabase.functions.invoke<LinkPreviewResult>("link-preview", {
        body: { input: query },
      });
      if (cancelled) return;
      const result: LinkPreviewResult = error || !data ? { ok: false, error: "Couldn't load a preview right now." } : data;
      setResolved({ query, result });
      report(result);
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  if (!query) return null;
  const loading = resolved.query !== query;

  return (
    <div aria-live="polite" aria-busy={loading}>
      {loading ? <PreviewSkeleton /> : resolved.result && <PreviewCard result={resolved.result} />}
    </div>
  );
}

function PreviewCard({ result }: { result: LinkPreviewResult }) {
  if (!result.ok) {
    return (
      <div className="flex items-start gap-3 border border-dashed border-line px-4 py-3 text-sm">
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
        <div>
          <p>{result.error}</p>
          {result.hint && <p className="mt-0.5 text-muted">{result.hint}</p>}
        </div>
      </div>
    );
  }

  const title = result.title ?? result.handle ?? result.hostname;
  const subtitle = result.title && result.handle ? result.handle : null;
  // Shown when the page itself couldn't be read (e.g. a social login wall):
  // the link is still valid, so describe it rather than apologize.
  const linkText = result.finalUrl.replace(/^https?:\/\/(www\.)?/, "");
  const fallback = result.platform
    ? result.handle
      ? `${result.platform.name} profile · ${linkText}`
      : linkText
    : linkText;

  return (
    <a
      href={result.finalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex gap-4 border border-line bg-background p-3 shadow-block-sm hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <Thumb key={result.url} result={result} />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className={`size-1.5 rounded-full ${result.platform ? "bg-blush" : "bg-brand"}`} aria-hidden="true" />
            {result.platform?.name ?? "Website"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{result.hostname}</span>
        </div>
        <p className="truncate text-sm font-semibold group-hover:underline">{title}</p>
        {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        {result.description ? (
          <p className="line-clamp-2 text-xs text-muted">{result.description}</p>
        ) : (
          !result.fetched && <p className="truncate text-xs text-muted">{fallback}</p>
        )}
      </div>
    </a>
  );
}

/** Image if the page has one, otherwise its icon, otherwise a brand avatar/glyph. */
function Thumb({ result }: { result: Extract<LinkPreviewResult, { ok: true }> }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [result.image, result.favicon].find((s): s is string => !!s && !failed.includes(s));

  if (src) {
    const isIcon = src === result.favicon;
    return (
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden border border-line bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary third-party hosts */}
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed((f) => [...f, src])}
          className={isIcon ? "size-8 object-contain" : "size-full object-cover"}
        />
      </span>
    );
  }

  // Social profile without a readable page: people are circles, so show an
  // avatar disc with the handle's initial, offset on a violet block (the mark).
  if (result.platform && result.handle) {
    return (
      <span className="relative grid size-16 shrink-0 place-items-center bg-surface" aria-hidden="true">
        <span className="absolute top-1.5 right-1.5 size-7 bg-brand" />
        <span className="relative grid size-11 place-items-center rounded-full bg-blush text-lg font-semibold text-[#0b0a10] uppercase">
          {result.handle.replace(/^@/, "").charAt(0)}
        </span>
      </span>
    );
  }

  const letter = (result.platform?.name ?? result.hostname).charAt(0).toUpperCase();
  return (
    <span className="grid size-16 shrink-0 place-items-center bg-brand text-xl font-semibold text-white" aria-hidden="true">
      {letter}
    </span>
  );
}

function PreviewSkeleton() {
  return (
    <div className="flex gap-4 border border-line p-3" aria-label="Loading preview">
      <span className="flex size-16 shrink-0 items-center justify-center bg-surface">
        <Loader className="text-[9px] text-foreground" />
      </span>
      <div className="flex flex-1 flex-col justify-center gap-2">
        <span className="h-2.5 w-24 bg-surface" />
        <span className="h-3 w-48 bg-surface" />
        <span className="h-2.5 w-64 max-w-full bg-surface" />
      </div>
    </div>
  );
}
