"use client";

import { useActionState, useState } from "react";
import { Loader } from "@/components/brand/loader";
import { resetOrganization, type ResetState } from "./actions";

/** Two-step reset: open, choose what goes, then confirm. */
export function ResetOrganization({ name }: { name: string | null }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetOrganization, undefined);
  const [open, setOpen] = useState(false);

  if (!open)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-secondary h-9 px-4 text-sm" onClick={() => setOpen(true)} disabled={!name}>
          Reset organization…
        </button>
        <span className="text-xs text-muted">{name ? `Currently: ${name}` : "No organization yet."}</span>
      </div>
    );

  return (
    <form action={action} className="flex flex-col gap-3 border border-blush p-4">
      <input type="hidden" name="confirm" value="reset" />
      <p className="text-sm">
        This deletes <span className="font-medium">{name}</span>: its details, brand kit, logos, fonts and style. Onboarding opens again right after.
        It can&apos;t be undone.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="everything" className="size-4 accent-[var(--color-brand)]" />
        Also delete blog posts with their images, and disconnect every channel
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary h-9 px-4 text-sm" disabled={pending}>
          {pending ? (
            <>
              <Loader className="text-[9px]" /> Deleting…
            </>
          ) : (
            "Delete and start over"
          )}
        </button>
        <button type="button" className="btn btn-secondary h-9 px-4 text-sm" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
        {state?.error && (
          <span role="alert" className="flex items-center gap-2 text-xs">
            <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}
