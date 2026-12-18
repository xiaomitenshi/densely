"use client";

import { Loader } from "@/components/brand/loader";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ILLUSTRATION_COUNTS, illustrationStyle } from "@/lib/blog";
import { illustrateBlogPost, type IllustrateState } from "../actions";
import { IllustrationOptions } from "../illustration-options";

type Draw = { force: boolean; style?: string; count?: number };

/**
 * Illustration status for a post. A new post ("pending") starts drawing once,
 * automatically. Afterwards the user can change the style and number of
 * pictures and redraw. Errors are shown with a retry.
 */
export function Illustrations({
  postId,
  status,
  error,
  style,
  count,
  drawn,
}: {
  postId: string;
  status: string;
  error?: string;
  style: string;
  count: number;
  drawn: number;
}) {
  const [state, draw, pending] = useActionState<IllustrateState, Draw>(
    (_, d) => illustrateBlogPost(postId, d.force, { style: d.style, count: d.count }),
    undefined,
  );
  const started = useRef(false);
  const [open, setOpen] = useState(false);
  const [nextStyle, setNextStyle] = useState(style);
  const [nextCount, setNextCount] = useState(String(count));

  useEffect(() => {
    if (status !== "pending" || started.current) return;
    started.current = true;
    startTransition(() => draw({ force: false }));
  }, [status, draw]);

  const busy = pending || status === "pending";
  const message = state?.error ?? (status === "failed" ? error : undefined);
  const countLabel = ILLUSTRATION_COUNTS.find((c) => c.value === String(count))?.label ?? `${count} pictures`;
  const redraw = () => {
    setOpen(false);
    startTransition(() => draw({ force: true, style: nextStyle, count: Number(nextCount) }));
  };

  return (
    <section className="border border-line bg-background text-sm" aria-live="polite" aria-label="Illustrations">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        {busy ? <Loader className="text-[8px] text-foreground" /> : <span className="size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />}
        <span className="min-w-0 flex-1">
          {busy ? (
            <>
              Drawing illustrations in your brand&apos;s colors…{" "}
              <span className="text-muted">A minute or two; the page shows a placeholder until then.</span>
            </>
          ) : status === "working" ? (
            <span className="text-muted">Illustrations are being drawn in another tab. Refresh in a minute, or redraw.</span>
          ) : message ? (
            <>
              {message} <span className="text-muted">The page uses a pattern in your brand colors instead.</span>
            </>
          ) : count === 0 ? (
            <span className="text-muted">No illustrations: the page uses a pattern in your brand colors.</span>
          ) : (
            <>
              {illustrationStyle(style).label} · {countLabel.toLowerCase()} <span className="text-muted">({drawn} drawn in your brand&apos;s palette)</span>
            </>
          )}
        </span>
        {!busy && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="btn btn-secondary h-8 px-3 text-xs">
            {open ? "Close" : message ? "Try again" : "Change illustrations"}
          </button>
        )}
      </div>
      {open && !busy && (
        <div className="flex flex-col gap-4 border-t border-line px-4 py-4">
          <div className="max-w-xl">
            <IllustrationOptions idPrefix="redraw" style={nextStyle} count={nextCount} onStyle={setNextStyle} onCount={setNextCount} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={redraw} className="btn btn-primary h-9 px-3 text-sm">
              {nextCount === "0" ? "Remove illustrations" : "Redraw illustrations"}
            </button>
            <span className="text-xs text-muted">Replaces the current pictures. Change what each one shows on the edit page.</span>
          </div>
        </div>
      )}
    </section>
  );
}
