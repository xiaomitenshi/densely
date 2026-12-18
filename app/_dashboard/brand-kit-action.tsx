"use client";

import { Loader } from "@/components/brand/loader";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { buildBrandKitWithAI, extractBrandKit } from "./brand-kit-actions";

/** "Re-read" button for an existing kit. */
export function RereadBrandKit() {
  const [state, action, pending] = useActionState(extractBrandKit, undefined);
  return (
    <div className="flex items-center gap-3">
      {state?.error && !pending && <span className="hidden max-w-64 truncate text-xs text-muted sm:inline" title={state.error}>{state.error}</span>}
      <form action={action}>
        <button className="btn btn-secondary h-8 px-3 text-xs" disabled={pending} aria-busy={pending}>
          {pending ? <><Loader className="text-[9px]" /> Reading…</> : "Re-read"}
        </button>
      </form>
    </div>
  );
}

/**
 * First read: starts automatically once when the dashboard opens without a
 * kit, then shows progress, or the error with a retry.
 */
export function FirstBrandKitRead({ host, basis }: { host: string; basis: string }) {
  const [state, action, pending] = useActionState(extractBrandKit, undefined);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startTransition(() => action());
  }, [action]);

  if (state?.error && !pending) {
    return (
      <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
        <p className="max-w-prose text-sm">{state.error}</p>
        <BuildWithAI basis={basis} intro="Or build it with AI instead" />
        <form action={action}>
          <button className="text-xs text-muted underline hover:text-foreground">Try reading {host} again</button>
        </form>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4" aria-busy="true" aria-live="polite">
      <p className="flex items-center gap-3 text-sm text-muted">
        <Loader className="text-[9px] text-foreground" />
        Reading the colors, type, shapes and voice on {host}…
      </p>
      <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-32 bg-background" />
        ))}
      </div>
    </div>
  );
}

/**
 * Builds the kit with AI from what's available. `basis` says what it'll use,
 * e.g. "your logo, fonts and business profile".
 */
export function BuildWithAI({ basis, intro, compact }: { basis: string; intro?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(buildBrandKitWithAI, undefined);
  const button = (
    <form action={action}>
      <button className={`btn ${compact ? "btn-secondary h-8 px-3 text-xs" : "btn-primary h-9 px-3 text-sm"}`} disabled={pending} aria-busy={pending}>
        {pending ? <><Loader className="text-[9px]" /> Building…</> : compact ? "Build with AI" : "Build brand kit with AI"}
      </button>
    </form>
  );
  if (compact) {
    return (
      <div className="flex items-center gap-3">
        {state?.error && !pending && <span className="hidden max-w-64 truncate text-xs text-muted sm:inline" title={state.error}>{state.error}</span>}
        {button}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {intro && <p className="text-sm font-medium">{intro}</p>}
      <p className="max-w-md text-xs text-muted">Uses {basis} to pick colors, type, shape and personality that fit together. You can rebuild or change fonts any time.</p>
      {button}
      {state?.error && !pending && (
        <p role="alert" className="flex items-center gap-2 text-xs">
          <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          {state.error}
        </p>
      )}
    </div>
  );
}
