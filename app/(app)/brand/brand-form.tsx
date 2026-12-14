"use client";

import { useActionState, useRef, useState } from "react";
import { LOGO_BUCKET, LOGO_TYPES, MAX_BRAND_NAME, MAX_LOGO_BYTES, type LogoMode } from "@/lib/brand";
import { createClient } from "@/lib/supabase/client";
import { saveBrand, type BrandState } from "./actions";

type Preview = { bg: string; text: string; heading: string; line: string };

/**
 * Brand name + logo. The logo can be the one detected on the website (the
 * default), an upload, or none. Uploads go from the browser straight to
 * Storage; saving records which one to use.
 */
export function BrandForm({
  ownerId,
  initialName,
  initialMode,
  detectedLogo,
  customLogo,
  website,
  preview,
}: {
  ownerId: string;
  initialName: string;
  initialMode: LogoMode;
  detectedLogo: string | null;
  customLogo: string | null;
  website: string | null;
  preview: Preview;
}) {
  const [state, action, pending] = useActionState<BrandState, FormData>(saveBrand, undefined);
  const [name, setName] = useState(initialName);
  const [mode, setMode] = useState<LogoMode>(initialMode);
  const [upload, setUpload] = useState<{ path: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const custom = upload?.url ?? customLogo;
  const shown = mode === "none" ? null : mode === "custom" ? custom : detectedLogo;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return setUploadError("Use a PNG, JPG or WebP image.");
    if (file.size > MAX_LOGO_BYTES) return setUploadError("Keep the logo under 1 MB.");
    setUploading(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${ownerId}/logo-${crypto.randomUUID()}.${ext}`;
    const supabase = createClient();
    if (!supabase) {
      setUploading(false);
      return setUploadError("Uploads aren't available: Supabase isn't configured.");
    }
    const { error } = await supabase.storage.from(LOGO_BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (error) return setUploadError("The upload didn't go through. Please try again.");
    setUpload({ path, url: supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl });
    setMode("custom");
    setDirty(true);
  };

  return (
    <form
      action={(formData) => {
        setDirty(false); // "Saved" shows until the next change
        action(formData);
      }}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="logo_path" value={upload?.path ?? ""} />

      <section className="flex flex-col border border-line bg-background" aria-labelledby="identity">
        <header className="border-b border-line px-4 py-3">
          <h2 id="identity" className="text-sm font-semibold tracking-tight">
            Name and logo
          </h2>
          <p className="text-xs text-muted">Used at the top of every page Zensely makes for you, like blog posts.</p>
        </header>
        <div className="flex flex-col gap-6 p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="brand-name" className="label">
              Brand name
            </label>
            <input
              id="brand-name"
              name="name"
              className="field"
              required
              maxLength={MAX_BRAND_NAME}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="label mb-1.5">Logo</legend>
            <LogoOption
              checked={mode === "detected"}
              disabled={!detectedLogo}
              onSelect={() => {
                setMode("detected");
                setDirty(true);
              }}
              image={detectedLogo}
              title="From your website"
              text={detectedLogo ? `Found on ${website ? new URL(website).hostname.replace(/^www\./, "") : "your site"}.` : "None found yet. Read your brand kit below to look again."}
            />
            <LogoOption
              checked={mode === "custom"}
              disabled={!custom}
              onSelect={() => {
                setMode("custom");
                setDirty(true);
              }}
              image={custom}
              title="Uploaded"
              text={custom ? "Your own file." : "PNG, JPG or WebP, up to 1 MB. A wide logo on a transparent background works best."}
              action={
                <>
                  <input ref={fileRef} type="file" accept={LOGO_TYPES.join(",")} className="sr-only" id="logo-file" onChange={(e) => onFile(e.target.files?.[0])} />
                  <label htmlFor="logo-file" className={`btn btn-secondary h-8 cursor-pointer px-3 text-xs ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    {uploading ? "Uploading…" : custom ? "Replace" : "Upload"}
                  </label>
                </>
              }
            />
            <LogoOption
              checked={mode === "none"}
              onSelect={() => {
                setMode("none");
                setDirty(true);
              }}
              image={null}
              title="No logo"
              text="Show just the name."
            />
            {uploadError && (
              <p role="alert" className="flex items-center gap-2 text-xs">
                <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
                {uploadError}
              </p>
            )}
          </fieldset>
        </div>
        <footer className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
          <button className="btn btn-primary h-9 px-3 text-sm" disabled={pending || uploading || (!dirty && !state?.error)}>
            {pending ? "Saving…" : "Save"}
          </button>
          <span role="status" className="text-sm">
            {state?.error ? state.error : state?.saved && !dirty ? <span className="text-muted">Saved. New and existing pages use it.</span> : null}
          </span>
        </footer>
      </section>

      {/* How it looks at the top of a generated page, in the brand's own colors. */}
      <section className="flex flex-col gap-2 lg:sticky lg:top-8" aria-label="Preview">
        <span className="label">Preview</span>
        <div className="border border-line shadow-block-sm" style={{ background: preview.bg, color: preview.text }}>
          <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: `1px solid ${preview.line}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- remote logo URL */}
            {shown && <img src={shown} alt="" className="h-7 w-auto max-w-40 object-contain" />}
            <span className="truncate text-[17px] font-semibold tracking-tight" style={{ fontFamily: preview.heading }}>
              {name.trim() || "Your brand"}
            </span>
            <span className="ml-auto text-sm opacity-60">Blog</span>
          </div>
          <div className="flex flex-col gap-2 px-5 py-6">
            <span className="h-3 w-2/3" style={{ background: preview.line }} />
            <span className="h-2 w-full opacity-70" style={{ background: preview.line }} />
            <span className="h-2 w-5/6 opacity-70" style={{ background: preview.line }} />
          </div>
        </div>
      </section>
    </form>
  );
}

function LogoOption({
  checked,
  disabled,
  onSelect,
  image,
  title,
  text,
  action,
}: {
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
  image: string | null;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border border-line p-3 has-checked:border-brand has-checked:bg-surface">
      <label className={`flex min-w-0 flex-1 items-center gap-3 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <input type="radio" name="logo-choice" checked={checked} disabled={disabled} onChange={onSelect} className="size-4 shrink-0 accent-[var(--color-brand)]" />
        <span className="flex h-12 w-24 shrink-0 items-center justify-center border border-line bg-surface p-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- remote logo URL */}
          {image ? <img src={image} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[11px] text-muted">Aa</span>}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-medium">{title}</span>
          <span className="text-xs text-muted">{text}</span>
        </span>
      </label>
      {action}
    </div>
  );
}
