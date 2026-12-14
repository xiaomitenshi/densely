"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { extractBrandKit } from "./brand-kit-actions";

/** "Re-read" button for an existing kit. */
export function RereadBrandKit() {
  const [state, action, pending] = useActionState(extractBrandKit, undefined);
  return (
    <div className="flex items-center gap-3">
      {state?.error && !pending && <span className="hidden max-w-64 truncate text-xs text-muted sm:inline" title={state.error}>{state.error}</span>}
      <form action={action}>
        <button className="btn btn-secondary h-8 px-3 text-xs" disabled={pending} aria-busy={pending}>
          {pending ? "Reading…" : "Re-read"}
        </button>
      </form>
    </div>
  );
}

/**
 * First read: starts automatically once when the dashboard opens without a
 * kit, then shows progress, or the error with a retry.
 */
export function FirstBrandKitRead({ host }: { host: string }) {
  const [state, action, pending] = useActionState(extractBrandKit, undefined);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startTransition(() => action());
  }, [action]);

  if (state?.error && !pending) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
        <p className="text-sm">{state.error}</p>
        <form action={action}>
          <button className="btn btn-secondary h-8 px-3 text-xs">Try again</button>
        </form>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4" aria-busy="true" aria-live="polite">
      <p className="text-sm text-muted">Reading the colors, type, shapes and voice on {host}…</p>
      <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-32 bg-background motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  );
}
