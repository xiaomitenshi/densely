"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Loader } from "@/components/brand/loader";
import { Select } from "@/components/ui/select";
import { describeInfographic, type Infographic } from "@/lib/audience";
import { drawInfographic, infographicFont, loadInfographicFont } from "@/lib/infographic-canvas";
import type { Palette } from "@/lib/palette";
import type { PublishTarget } from "@/lib/publishing/types";
import { generateInfographic } from "./actions";
import { CONTENT_NOTE, PREVIEW_NOTE, SHARE_NOTE, StepPanel } from "./panels";

/**
 * Three steps: content (step 1) → preview (2) → caption, download, post (3).
 * Desktop: steps 1 and 3 in a side column, the preview beside them. Phones:
 * one column in step order.
 */
export function AudienceStudio({ brand, palette, configured, targets, connectionsError, postsError, posts }: {
  brand: string;
  palette: Palette;
  configured: boolean;
  targets: PublishTarget[];
  connectionsError: boolean;
  postsError: boolean;
  posts: { id: string; title: string }[];
}) {
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<Infographic | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [caption, setCaption] = useState("");
  const [destination, setDestination] = useState(targets[0]?.id ?? "");
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [review, setReview] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [postedUrl, setPostedUrl] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLElement>(null);
  const inFlight = useRef(false);
  const target = targets.find(p => p.id === destination);
  const captionLength = Array.from(caption.trim()).length;
  const overLimit = target ? captionLength > target.captionLimit : false;
  const canReview = target && captionLength > 0 && !overLimit && !postedUrl;
  const busy = generating || publishing;

  // Draw once the brand font is loaded, so the first image isn't painted in a fallback font.
  useEffect(() => {
    const el = canvas.current;
    if (!draft || !el) return;
    let cancelled = false;
    const family = infographicFont(el);
    loadInfographicFont(family, describeInfographic(draft) + brand).then(() => {
      if (!cancelled) setDrawn(drawInfographic(el, draft, brand, palette, family));
    });
    return () => { cancelled = true; };
  }, [draft, brand, palette]);

  /** Redraws right before export, so the PNG matches what's on screen. */
  function render() {
    const el = canvas.current;
    return el && draft && drawInfographic(el, draft, brand, palette, infographicFont(el)) ? el : null;
  }

  async function generate(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !configured) return;
    if (!topic.trim() && !source) { setGenerationError("Enter a topic or choose a blog post."); return; }
    inFlight.current = true;
    setGenerating(true);
    setGenerationError("");
    setReview(false);
    try {
      const result = await generateInfographic(topic, notes, source);
      if (result.error) { setGenerationError(result.error); return; }
      if (!result.draft) { setGenerationError("No draft was returned."); return; }
      setDrawn(false);
      setDraft(result.draft);
      setCaption(result.draft.caption);
      setPublishError("");
      setPostedUrl("");
      // On one column the preview is below the form; bring it into view.
      if (!matchMedia("(min-width: 64rem)").matches) {
        preview.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    } catch {
      setGenerationError("Couldn't generate the infographic. Try again.");
    } finally {
      setGenerating(false);
      inFlight.current = false;
    }
  }

  async function publish() {
    if (inFlight.current || !draft || !target || !canReview || !review) return;
    inFlight.current = true;
    setPublishing(true);
    setPublishError("");
    let submitted = false;
    try {
      const el = render();
      if (!el) throw new Error("No canvas");
      const png = el.toDataURL("image/png").split(",")[1];
      if (!png) throw new Error("No image");
      submitted = true;
      const response = await fetch("/api/audience/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: target.id, connectionId: target.connectionId, version: target.version, caption: caption.trim(), png }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setPublishError(result.error || "The post wasn't confirmed. Check the account before retrying.");
        return;
      }
      setPostedUrl(result.url);
    } catch {
      setPublishError(submitted ? "The post wasn't confirmed. Check your account before trying again." : "Couldn't prepare the image for posting.");
    } finally {
      setReview(false);
      setPublishing(false);
      inFlight.current = false;
    }
  }

  function download() {
    render()?.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "zensely-infographic.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      {/* On phones this wrapper dissolves, so `order` puts the preview between steps 1 and 3. */}
      <div className="contents lg:flex lg:flex-col lg:gap-6">
        <StepPanel step={1} title="Content" note={CONTENT_NOTE} accent className="order-1">
          {!configured && (
            <p className="flex items-start gap-3 border-b border-line px-4 py-3 text-sm">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
              <span>
                Writing isn&apos;t set up yet.{" "}
                <span className="text-muted">
                  Add <code className="font-mono text-xs">OPENAI_API_KEY</code> to the server environment and restart.
                </span>
              </span>
            </p>
          )}
          <form onSubmit={generate} className="flex flex-col gap-4 p-4" aria-busy={generating} noValidate>
            {posts.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <label className="label" htmlFor="audience-source">
                  Blog post <span className="font-normal text-muted">optional</span>
                </label>
                <Select id="audience-source" value={source} onChange={setSource} clearLabel="No blog post" placeholder="Choose a blog post"
                  options={posts.map(post => ({ value: post.id, label: post.title }))} />
              </div>
            )}
            {postsError && <p className="text-xs text-muted" role="status">Blog posts couldn&apos;t load. You can still start from a topic.</p>}
            <div className="flex flex-col gap-1.5">
              <label className="label" htmlFor="audience-topic">
                Topic {source && <span className="font-normal text-muted">optional</span>}
              </label>
              <input id="audience-topic" className="field" value={topic} onChange={e => setTopic(e.target.value)} maxLength={240}
                placeholder={source ? "Leave empty to use the post as is" : "e.g. Three ways to get started"} disabled={!configured || generating} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="label" htmlFor="audience-notes">
                Notes <span className="font-normal text-muted">optional</span>
              </label>
              <textarea id="audience-notes" className="field h-auto resize-y py-2" rows={3} value={notes} onChange={e => setNotes(e.target.value)}
                maxLength={2000} placeholder="Facts, the angle, or what readers should do next" disabled={!configured || generating} />
            </div>
            <div className="flex flex-col gap-2">
              <button className="btn btn-primary w-full" disabled={!configured || busy || (!topic.trim() && !source)}>
                {generating ? <><Loader className="text-[9px]" /> Writing…</> : draft ? "Generate again" : "Generate infographic"}
              </button>
              {generationError && (
                <span role="alert" className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
                  {generationError}
                </span>
              )}
            </div>
          </form>
        </StepPanel>

        <StepPanel step={3} title="Share" note={SHARE_NOTE} className="order-3">
          {!draft ? (
            <p className="px-4 py-6 text-sm text-muted">Generate an infographic first. Then edit the caption, download the PNG or post it.</p>
          ) : (
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="audience-caption" className="label">Caption</label>
                  {target && (
                    <span id="audience-caption-count" className={`text-xs tabular-nums ${overLimit ? "font-medium text-foreground" : "text-muted"}`}>
                      {captionLength}/{target.captionLimit}
                    </span>
                  )}
                </div>
                <textarea id="audience-caption" className="field h-auto resize-y py-2" rows={3} value={caption} maxLength={500} disabled={publishing}
                  aria-invalid={overLimit || undefined} aria-describedby={target ? "audience-caption-count" : undefined}
                  onChange={e => { setCaption(e.target.value); setReview(false); }} />
                {overLimit && target && <span className="text-xs text-muted">Shorten it to {target.captionLimit} characters to post on {target.label}.</span>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="label" htmlFor="audience-target">Post to</label>
                {targets.length > 0 ? (
                  <Select id="audience-target" value={destination} onChange={id => { setDestination(id); setReview(false); }}
                    options={targets.map(t => ({ value: t.id, label: `${t.label} · @${t.handle}` }))} />
                ) : (
                  <p className="text-sm text-muted">
                    {connectionsError ? "Connected accounts couldn't load." : "No account that supports image posts is connected."}{" "}
                    <Link href="/app/channels" className="font-medium text-accent underline underline-offset-2">Connect one in Channels</Link>
                  </p>
                )}
              </div>

              {publishError && (
                <p role="alert" className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
                  {publishError}
                </p>
              )}

              {postedUrl && target ? (
                <p role="status" className="flex items-start gap-2 border border-line bg-surface px-3 py-2.5 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                  <span>
                    Posted to @{target.handle} on {target.label}.{" "}
                    <a href={postedUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">View post</a>
                  </span>
                </p>
              ) : review && target ? (
                <div className="flex flex-col gap-3 border border-line bg-surface p-3">
                  <p className="text-sm">Post this image and caption publicly to @{target.handle} on {target.label}?</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={publish}>
                      {publishing ? <><Loader className="text-[9px]" /> Posting…</> : "Post now"}
                    </button>
                    <button type="button" className="btn btn-secondary" disabled={publishing} onClick={() => setReview(false)}>Cancel</button>
                  </div>
                </div>
              ) : null}

              {!review && (
                <div className="flex flex-wrap gap-2">
                  {targets.length > 0 && !postedUrl && (
                    <button type="button" className="btn btn-primary" disabled={!canReview || busy || !drawn} onClick={() => setReview(true)}>
                      Post to {target?.label ?? "channel"}…
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary" onClick={download} disabled={busy || !drawn}>Download PNG</button>
                </div>
              )}
            </div>
          )}
        </StepPanel>
      </div>

      <StepPanel ref={preview} step={2} title="Preview" note={PREVIEW_NOTE} className="order-2 scroll-mt-4" aria-busy={generating || (Boolean(draft) && !drawn)}>
        <div className="p-4">
          <div className="relative aspect-square w-full">
            <canvas ref={canvas} width={1200} height={1200} role={draft ? "img" : undefined} aria-hidden={draft ? undefined : true}
              aria-label={draft ? describeInfographic(draft) : undefined}
              className={`block size-full border border-line motion-safe:transition-opacity ${draft && drawn ? "" : "invisible"} ${generating ? "opacity-40" : ""}`} />
            {(!draft || !drawn || generating) && (
              <div className={`absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center ${draft && drawn ? "" : "border border-dashed border-line bg-surface"}`}>
                {generating || (draft && !drawn) ? (
                  <>
                    <Loader className="text-[12px] text-foreground" />
                    <p role="status" className="text-sm text-muted">{generating ? "Writing the infographic…" : "Drawing…"}</p>
                  </>
                ) : (
                  <>
                    <span className="size-3 rounded-full bg-blush" aria-hidden="true" />
                    <p className="font-semibold tracking-tight">No infographic yet</p>
                    <p className="max-w-xs text-sm text-muted">Fill in step 1 and generate. A title, three points and a takeaway appear here in your brand colors.</p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </StepPanel>
    </div>
  );
}
