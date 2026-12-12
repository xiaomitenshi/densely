"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { normalizeLink } from "@/lib/onboarding/options";
import { addTouchpoint, type AddTouchpointState } from "../(app)/channels/actions";

export type SetupPlatform = {
  id: string;
  name: string;
  color: string;
  ink: string;
  path?: string; // official mark (Simple Icons path)
  mark: string;
  hosts: string[];
  signup: { url: string; note: string };
  /** Set when the platform is already one of the touchpoints ("" = linked without a handle). */
  handle?: string;
};

/**
 * Guided setup for the popular platforms. Accounts can't be created on a
 * user's behalf (no platform offers an API for it, and automated sign-ups
 * break their terms), so this opens each official sign-up page, hands over a
 * consistent handle and bio to paste, and saves the new profile link as a
 * touchpoint.
 */
export function SetupPopular({
  platforms,
  suggestedHandle,
  bio,
}: {
  platforms: SetupPlatform[];
  suggestedHandle: string;
  bio: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const done = platforms.filter((p) => p.handle !== undefined).length;

  return (
    <>
      <button type="button" onClick={() => dialogRef.current?.showModal()} className="btn btn-primary h-8 px-3 text-xs">
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
        Set up popular platforms
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="setup-title"
        className="m-auto w-[min(100%-2rem,40rem)] max-w-none overflow-visible bg-transparent p-0 text-foreground backdrop:bg-[#0b0a10]/70"
      >
        <div className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col border border-line bg-background shadow-block-lg">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
            <div>
              <h2 id="setup-title" className="text-lg font-semibold tracking-tight">
                Set up popular platforms
              </h2>
              <p className="mt-1 text-sm text-muted">
                Create each account on the platform&apos;s own sign-up page, then paste the profile link here.
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()}
              className="grid size-8 shrink-0 cursor-pointer place-items-center border border-line text-muted hover:bg-surface hover:text-foreground">
              <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 [scrollbar-gutter:stable]">
            {/* Same name and bio everywhere keeps the brand consistent. */}
            <section aria-label="Use the same details everywhere" className="grid gap-px border border-line bg-line sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <Kit label="Handle" value={suggestedHandle ? `@${suggestedHandle}` : ""} copy={suggestedHandle} empty="Pick one that fits on every platform" />
              <Kit label="Bio" value={bio} copy={bio} empty="Add a summary to get a suggested bio" clamp />
            </section>

            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium">
                {done} of {platforms.length} set up
              </p>
              <div className="flex gap-1" aria-hidden="true">
                {platforms.map((p) => (
                  <span key={p.id} className={`h-1.5 w-6 ${p.handle !== undefined ? "bg-brand" : "bg-line"}`} />
                ))}
              </div>
            </div>

            <ol className="flex flex-col border border-line">
              {platforms.map((p) => (
                <PlatformRow key={p.id} platform={p} />
              ))}
            </ol>
          </div>
        </div>
      </dialog>
    </>
  );
}

function Kit({ label, value, copy, empty, clamp }: { label: string; value: string; copy: string; empty: string; clamp?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <div className="flex min-w-0 flex-col gap-2 bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{label}</span>
        {copy && (
          <button type="button" onClick={() => navigator.clipboard.writeText(copy).then(() => setCopied(true))}
            className="cursor-pointer border border-line px-2 py-0.5 text-[11px] font-medium hover:bg-surface">
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>
      {value ? (
        <p className={`text-sm ${clamp ? "line-clamp-3" : "truncate font-semibold"}`}>{value}</p>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  );
}

function PlatformLogo({ platform }: { platform: SetupPlatform }) {
  return (
    <span style={{ backgroundColor: platform.color, color: platform.ink }}
      className="grid size-9 shrink-0 place-items-center ring-1 ring-line ring-inset" aria-hidden="true">
      {platform.path ? (
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="currentColor">
          <path d={platform.path} />
        </svg>
      ) : (
        <span className="text-xs font-bold">{platform.mark}</span>
      )}
    </span>
  );
}

function PlatformRow({ platform }: { platform: SetupPlatform }) {
  const [state, action, pending] = useActionState<AddTouchpointState, FormData>(addTouchpoint, undefined);
  const [clientError, setClientError] = useState<string>();
  const linked = platform.handle !== undefined;
  const error = clientError ?? state?.error;

  // Make sure the pasted link belongs to this platform before saving.
  const check = (e: React.FormEvent<HTMLFormElement>) => {
    const raw = String(new FormData(e.currentTarget).get("url") ?? "");
    const link = normalizeLink(raw);
    if ("error" in link) return (e.preventDefault(), setClientError(link.error));
    const host = new URL(link.url).hostname.replace(/^(www|m)\./, "");
    if (!platform.hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      e.preventDefault();
      setClientError(`That doesn't look like a link to ${platform.name}.`);
      return;
    }
    setClientError(undefined);
  };

  return (
    <li className="flex flex-col gap-3 border-b border-line p-4 last:border-b-0">
      <div className="flex items-center gap-3">
        <PlatformLogo platform={platform} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{platform.name}</p>
          <p className="truncate text-xs text-muted">{platform.signup.note}</p>
        </div>
        {linked ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium">
            <span className="grid size-4 place-items-center bg-brand text-[10px] text-white" aria-hidden="true">✓</span>
            {platform.handle || "Linked"}
          </span>
        ) : (
          <a href={platform.signup.url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary h-8 shrink-0 px-3 text-xs">
            Sign up
            <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M6 3h7v7M13 3L4 12" />
            </svg>
            <span className="sr-only">(opens {platform.name} in a new tab)</span>
          </a>
        )}
      </div>
      {!linked && (
        <form action={action} onSubmit={check} className="flex gap-2 pl-12">
          <input name="url" aria-label={`${platform.name} profile link`} inputMode="url" spellCheck={false}
            placeholder={`Paste your ${platform.name} profile link`}
            aria-invalid={!!error} onChange={() => setClientError(undefined)}
            className="field h-8 min-w-0 flex-1 text-xs" />
          <button type="submit" disabled={pending} className="btn btn-secondary h-8 shrink-0 px-3 text-xs">
            {pending ? "Saving…" : "Add"}
          </button>
        </form>
      )}
      {!linked && error && (
        <p className="flex items-center gap-2 pl-12 text-xs">
          <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          {error}
        </p>
      )}
    </li>
  );
}
