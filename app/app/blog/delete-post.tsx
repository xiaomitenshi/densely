"use client";

import { Loader } from "@/components/brand/loader";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { deleteBlogPost } from "./actions";

/**
 * Delete with an inline confirm step (no browser dialog). `compact` is the
 * icon-only version that sits on a post card.
 */
export function DeletePost({ id, title, compact = false }: { id: string; title: string; compact?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLFormElement>(null);

  // Escape or clicking elsewhere backs out of the confirm step.
  useEffect(() => {
    if (!confirming) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirming(false);
    const onDown = (e: PointerEvent) => !wrapRef.current?.contains(e.target as Node) && setConfirming(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [confirming]);

  return (
    <form ref={wrapRef} action={deleteBlogPost} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      {confirming ? (
        <>
          {!compact && <span className="text-sm text-muted">Delete this post?</span>}
          <button ref={cancelRef} type="button" onClick={() => setConfirming(false)} className="btn btn-secondary h-8 px-2.5 text-xs">
            Cancel
          </button>
          <ConfirmButton />
        </>
      ) : compact ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Delete “${title}”`}
          title="Delete"
          className="flex size-8 cursor-pointer items-center justify-center border border-line bg-background text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <TrashIcon />
        </button>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="btn btn-secondary h-9 px-3 text-sm">
          Delete
        </button>
      )}
    </form>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="btn h-8 border border-foreground bg-foreground px-2.5 text-xs text-background">
      {pending ? <><Loader className="text-[9px]" /> Deleting…</> : "Delete"}
    </button>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
      <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.75 6.5v4.5M9.25 6.5v4.5" fill="none" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}
