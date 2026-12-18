"use client";

import { useRef, useState } from "react";
import { Loader } from "@/components/brand/loader";
import {
  LOGO_BUCKET,
  LOGO_EXT,
  LOGO_TYPES,
  MAX_LOGO_BYTES,
  MAX_LOGOS,
  resolveLogo,
  svgProblem,
  type BrandLogos,
  type LogoItem,
  type LogoRef,
} from "@/lib/brand";
import type { Mode } from "@/lib/palette";
import { removeBackground, removeSvgBackground } from "@/lib/remove-bg";
import { createClient } from "@/lib/supabase/client";

type LogoType = (typeof LOGO_TYPES)[number];

/**
 * The logo library: the website's logo, every upload, and "no logo" (plus
 * "same as light" in dark mode). Clicking a tile uses it for the mode being
 * edited. Uploads go straight to the user's Storage folder; a tile removed
 * before saving deletes its file right away (saved ones are deleted on save).
 */
const DETECTED_LOGO_PROXY = "/api/brand/detected-logo";

export function LogoLibrary({
  ownerId,
  logos,
  savedPaths,
  mode,
  detectedLogo,
  website,
  thumbBg,
  onChange,
}: {
  ownerId: string;
  logos: BrandLogos;
  /** Paths already saved on the business (their files are removed on save, not here). */
  savedPaths: string[];
  mode: Mode;
  detectedLogo: string | null;
  website: string | null;
  /** The active mode's background, so tiles show how each logo reads on it. */
  thumbBg: string;
  onChange: (next: BrandLogos) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "bg" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ logos: BrandLogos; added: string; replaced: string | null } | null>(null);
  // Uploads that sit on a flat background: offered a one-click cleanup (already computed locally).
  const [suggest, setSuggest] = useState<{ path: string; name: string; before: string; after: string; blob: Blob }[]>([]);
  const [working, setWorking] = useState<string | null>(null);

  const pick = (ref: LogoRef, base = logos) => onChange({ ...base, [mode]: ref });

  const upload = async (blob: Blob, type: LogoType, name: string): Promise<LogoItem | null> => {
    const supabase = createClient();
    if (!supabase) {
      setError("Uploads aren't available: Supabase isn't configured.");
      return null;
    }
    const path = `${ownerId}/logo-${crypto.randomUUID()}.${LOGO_EXT[type]}`;
    const { error: upErr } = await supabase.storage.from(LOGO_BUCKET).upload(path, blob, { contentType: type });
    if (upErr) {
      setError("The upload didn't go through. Please try again.");
      return null;
    }
    return { path, url: supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl, name: name.slice(0, 60) || "Logo" };
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    settleUndo();
    const room = MAX_LOGOS - logos.items.length;
    if (room <= 0) return setError(`You can keep up to ${MAX_LOGOS} logos. Remove one first.`);
    setBusy("upload");
    let next = logos;
    const found: typeof suggest = [];
    for (const file of [...files].slice(0, room)) {
      if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
        setError(`${file.name}: use a PNG, JPG, WebP or SVG image.`);
        continue;
      }
      if (file.size > MAX_LOGO_BYTES) {
        setError(`${file.name}: keep logos under 1 MB.`);
        continue;
      }
      if (file.type === "image/svg+xml") {
        const problem = svgProblem(await file.text());
        if (problem) {
          setError(`${file.name}: ${problem}`);
          continue;
        }
      }
      const item = await upload(file, file.type as LogoType, file.name.replace(/\.[a-z]+$/i, ""));
      if (!item) continue;
      next = { ...next, items: [...next.items, item], [mode]: item.path };
      {
        // Checked on the local file, so it works whatever the storage headers.
        const before = URL.createObjectURL(file);
        const result =
          file.type === "image/svg+xml"
            ? ((r) => (r.ok ? { ok: true as const, blob: new Blob([r.svg], { type: "image/svg+xml" }) } : r))(removeSvgBackground(await file.text()))
            : await removeBackground(before);
        if (result.ok) found.push({ path: item.path, name: item.name, before, after: URL.createObjectURL(result.blob), blob: result.blob });
        else URL.revokeObjectURL(before);
      }
    }
    setSuggest((s) => [...s, ...found]);
    if (files.length > room) setError(`Only ${room} more fit: you can keep up to ${MAX_LOGOS} logos.`);
    onChange(next);
    setBusy(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const remove = async (item: LogoItem) => {
    settleUndo();
    setSuggest((s) => s.filter((x) => x.path !== item.path));
    const unref = (ref: LogoRef, fallback: LogoRef) => (ref === item.path ? fallback : ref);
    onChange({ items: logos.items.filter((i) => i.path !== item.path), light: unref(logos.light, "detected"), dark: unref(logos.dark, "same") });
    if (!savedPaths.includes(item.path)) await createClient()?.storage.from(LOGO_BUCKET).remove([item.path]);
  };

  /** Deletes a file that was never saved (saved ones are deleted on save). */
  const discard = async (path: string | null) => {
    if (path && !savedPaths.includes(path)) await createClient()?.storage.from(LOGO_BUCKET).remove([path]);
  };
  /** Clears Undo; the file it could have brought back is no longer needed. */
  const settleUndo = () => {
    if (undo) void discard(undo.replaced);
    setUndo(null);
  };

  /**
   * Swaps a logo (an upload, or the website's) for a background-free PNG.
   * Uploads are replaced in place, keeping their light/dark use; the website
   * logo gets a new tile that takes over wherever it was used.
   */
  const applyClean = async (ref: LogoRef, blob: Blob, base: BrandLogos) => {
    if (blob.size > MAX_LOGO_BYTES) return setError("The cleaned-up logo is over 1 MB. Upload a smaller version.");
    const old = base.items.find((i) => i.path === ref);
    const type: LogoType = blob.type === "image/svg+xml" ? "image/svg+xml" : "image/png";
    const item = await upload(blob, type, `${old?.name ?? "Website logo"}${old ? "" : " (no background)"}`);
    if (!item) return;
    const swap = (r: LogoRef) => (r === ref ? item.path : r);
    const items = old ? base.items.map((i) => (i.path === ref ? item : i)) : [...base.items, item];
    settleUndo();
    setUndo({ logos: base, added: item.path, replaced: old ? old.path : null });
    onChange({ items, light: swap(base.light), dark: swap(base.dark) });
  };

  const dismiss = (path: string) =>
    setSuggest((list) =>
      list.filter((x) => {
        if (x.path !== path) return true;
        URL.revokeObjectURL(x.before);
        URL.revokeObjectURL(x.after);
        return false;
      }),
    );

  const cleanSvgFromUrl = async (url: string): Promise<{ ok: true; blob: Blob } | { ok: false; error: string }> => {
    let text: string;
    try {
      text = await (await fetch(url)).text();
    } catch {
      return { ok: false, error: "That SVG couldn't be loaded. Download it and upload it again." };
    }
    const r = removeSvgBackground(text);
    return r.ok ? { ok: true, blob: new Blob([r.svg], { type: "image/svg+xml" }) } : r;
  };

  const cleanTile = async (ref: LogoRef, url: string) => {
    setError(null);
    setWorking(ref);
    // The website's logo is fetched through our server: most sites don't allow
    // other pages to read their images' pixels.
    const src = ref === "detected" ? DETECTED_LOGO_PROXY : url;
    const result = /\.svg(\?|$)/i.test(url) ? await cleanSvgFromUrl(src) : await removeBackground(src);
    if (result.ok) await applyClean(ref, result.blob, logos);
    else setError(result.error);
    setWorking(null);
  };

  // The logo this mode shows ("same" follows light), for the always-visible button.
  const currentRef: LogoRef = mode === "dark" && logos.dark !== "same" ? logos.dark : logos.light;
  const currentUrl = resolveLogo(currentRef, logos, detectedLogo);
  const fullLibrary = currentRef === "detected" && logos.items.length >= MAX_LOGOS;
  const cleanBlocked = !currentUrl
    ? `Pick a logo for ${mode} mode first.`
    : fullLibrary
      ? `The library is full (${MAX_LOGOS}). Remove a logo first.`
      : null;

  const tiles: { ref: LogoRef; url: string | null; title: string; sub: string; item?: LogoItem; disabled?: boolean }[] = [
    ...(mode === "dark"
      ? [{ ref: "same", url: resolveLogo(logos.light, logos, detectedLogo), title: "Same as light", sub: "Follow light mode" }]
      : []),
    {
      ref: "detected",
      url: detectedLogo,
      title: "From website",
      sub: detectedLogo ? (website ? new URL(website).hostname.replace(/^www\./, "") : "Your site") : "None found yet",
      disabled: !detectedLogo,
    },
    ...logos.items.map((item, i) => ({
      ref: item.path,
      url: item.url,
      title: item.name || `Logo ${i + 1}`,
      sub: item.path.endsWith(".svg") ? "SVG" : "Upload",
      item,
    })),
    { ref: "none", url: null, title: "No logo", sub: "Just the name" },
  ];
  const selected = mode === "dark" ? logos.dark : logos.light;

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="label mb-1.5">
        Logos <span className="font-normal text-muted">· click one to use it in {mode} mode</span>
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const usedIn = (["light", "dark"] as const).filter(
            (m) => (m === "dark" && logos.dark === "same" ? logos.light : logos[m]) === t.ref && t.ref !== "same",
          );
          return (
            <div key={t.ref} className="relative min-w-0">
              <button
                type="button"
                disabled={t.disabled}
                aria-pressed={selected === t.ref}
                onClick={() => pick(t.ref)}
                className="flex w-full min-w-0 cursor-pointer flex-col gap-2 border border-line p-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-brand aria-pressed:bg-surface">
                <span className="flex h-14 items-center justify-center border border-line p-2" style={{ background: thumbBg }}>
                  {t.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- remote logo URL
                    <img src={t.url} alt="" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </span>
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{t.title}</span>
                </span>
                <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted">
                  <span className="truncate">{t.sub}</span>
                  {usedIn.map((m) => (
                    <span
                      key={m}
                      className="ml-auto shrink-0 border border-line bg-background px-1 text-[10px] text-foreground first-of-type:ml-auto">
                      {m === "light" ? "Light" : "Dark"}
                    </span>
                  ))}
                </span>
              </button>
              {working === t.ref && (
                <span className="absolute inset-0 grid place-items-center bg-background/70" role="status">
                  <Loader className="text-[10px] text-foreground" label="Removing background" />
                </span>
              )}
              {t.url && (t.item || t.ref === "detected") && (
                <button
                  type="button"
                  onClick={() => cleanTile(t.ref, t.url!)}
                  disabled={!!working || !!busy}
                  aria-label={`Remove the background from ${t.title}`}
                  title="Remove background"
                  className={`absolute top-1 grid size-6 cursor-pointer place-items-center border border-line bg-background text-muted hover:text-foreground disabled:opacity-50 ${t.item ? "right-8" : "right-1"}`}>
                  <EraseGlyph />
                </button>
              )}
              {t.item && (
                <button
                  type="button"
                  onClick={() => remove(t.item!)}
                  aria-label={`Remove ${t.title}`}
                  title="Remove"
                  className="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center border border-line bg-background text-muted hover:text-foreground">
                  <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {suggest.map((sg) => (
        <div
          key={sg.path}
          className="flex flex-wrap items-center gap-3 border border-brand bg-surface p-3"
          role="region"
          aria-label={`Background found on ${sg.name}`}>
          <span className="flex items-center gap-2" aria-hidden="true">
            <Checker src={sg.before} />
            <span className="text-muted">→</span>
            <Checker src={sg.after} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">{sg.name} has a solid background</span>
            <span className="text-xs text-muted">Remove it so the logo sits cleanly on any color, in light and dark mode.</span>
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary h-8 px-3 text-xs"
              disabled={!!working}
              onClick={async () => {
                setWorking(sg.path);
                await applyClean(sg.path, sg.blob, logos);
                setWorking(null);
                dismiss(sg.path);
              }}>
              {working === sg.path ? (
                <>
                  <Loader className="text-[9px]" /> Removing…
                </>
              ) : (
                "Remove background"
              )}
            </button>
            <button type="button" className="btn btn-secondary h-8 bg-background px-3 text-xs" onClick={() => dismiss(sg.path)}>
              Keep as is
            </button>
          </span>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={LOGO_TYPES.join(",")}
          className="sr-only"
          id="logo-files"
          onChange={(e) => onFiles(e.target.files)}
        />
        <label htmlFor="logo-files" className={`btn btn-secondary h-8 cursor-pointer px-3 text-xs ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy === "upload" ? (
            <>
              <Loader className="text-[9px]" /> Uploading…
            </>
          ) : (
            "Upload logos"
          )}
        </label>
        <button
          type="button"
          className="btn btn-secondary h-8 px-3 text-xs"
          disabled={!!busy || !!working}
          aria-describedby={cleanBlocked ? "clean-blocked" : undefined}
          onClick={() => (cleanBlocked ? setError(cleanBlocked) : cleanTile(currentRef, currentUrl!))}>
          {working && working === currentRef ? (
            <>
              <Loader className="text-[9px]" /> Removing…
            </>
          ) : (
            <>
              <EraseGlyph /> Remove background
            </>
          )}
        </button>
        {cleanBlocked && (
          <span id="clean-blocked" className="sr-only">
            {cleanBlocked}
          </span>
        )}
        {undo && !busy && (
          <button
            type="button"
            className="cursor-pointer text-xs text-accent underline"
            onClick={async () => {
              onChange(undo.logos);
              setUndo(null);
              await discard(undo.added);
            }}>
            Undo background removal
          </button>
        )}
        <span className="text-xs text-muted">
          SVG, PNG, JPG or WebP, up to 1 MB each · {logos.items.length}/{MAX_LOGOS}
        </span>
      </div>
      {error && (
        <p role="alert" className="flex items-center gap-2 text-xs">
          <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** A small preview on a checkerboard, so transparency is visible. */
function Checker({ src }: { src: string }) {
  return (
    <span
      className="flex h-10 w-16 items-center justify-center border border-line p-1"
      style={{ backgroundImage: "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%)", backgroundSize: "10px 10px" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img src={src} alt="" className="max-h-full max-w-full object-contain" />
    </span>
  );
}

function EraseGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M2.5 13.5h11M4 10.5 9.5 5l3 3L7 13.5H4.5L3 12z" />
      <path d="M6.5 8l3 3" />
    </svg>
  );
}
