"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Select } from "@/components/ui/select";
import { describeInfographic, type Infographic } from "@/lib/audience";
import { drawInfographic } from "@/lib/infographic-canvas";
import type { Palette } from "@/lib/palette";
import type { PublishTarget } from "@/lib/publishing/types";
import { generateInfographic } from "./actions";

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
  const [caption, setCaption] = useState("");
  const [destination, setDestination] = useState(targets[0]?.id ?? "");
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [review, setReview] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [postedUrl, setPostedUrl] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const inFlight = useRef(false);
  const target = targets.find(p => p.id === destination);
  const captionLength = Array.from(caption.trim()).length;
  const canReview = target && captionLength > 0 && captionLength <= target.captionLimit && !postedUrl;

  useEffect(() => {
    if (draft && canvas.current) drawInfographic(canvas.current, draft, brand, palette);
  }, [draft, brand, palette]);
  async function generate(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !configured) return;
    inFlight.current = true;
    setGenerating(true);
    setGenerationError("");
    setReview(false);
    try {
      const result = await generateInfographic(topic, notes, source);
      if (result.error) { setGenerationError(result.error); return; }
      if (!result.draft) { setGenerationError("No draft was returned."); return; }
      setDraft(result.draft);
      setCaption(result.draft.caption);
      setPublishError("");
      setPostedUrl("");
    } catch {
      setGenerationError("Couldn't generate the infographic. Try again.");
    } finally {
      setGenerating(false);
      inFlight.current = false;
    }
  }

  async function publish() {
    if (inFlight.current || !draft || !target || !canReview || !review || !canvas.current) return;
    inFlight.current = true;
    setPublishing(true);
    setPublishError("");
    let submitted = false;
    try {
      if (!drawInfographic(canvas.current, draft, brand, palette)) throw new Error("No canvas");
      const png = canvas.current.toDataURL("image/png").split(",")[1];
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
    if (!canvas.current || !draft || !drawInfographic(canvas.current, draft, brand, palette)) return;
    canvas.current.toBlob(blob => {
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
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <form onSubmit={generate} className="flex flex-col gap-4 border border-line bg-background p-5">
        <h2 className="text-lg font-semibold tracking-tight">Compose</h2>
        {posts.length ? <div className="grid gap-2">
          <label className="label" htmlFor="audience-source">Blog post (optional)</label>
          <Select id="audience-source" value={source} onChange={setSource} clearLabel="No blog post" placeholder="Choose a blog post"
            options={posts.map(post => ({ value: post.id, label: post.title }))} />
        </div> : null}
        {postsError ? <p className="text-sm text-muted" role="status">Blog posts couldn’t load. You can still start with a topic.</p> : null}
        <label className="grid gap-2 label">
          Topic{source ? " (optional)" : ""}
          <input className="field" value={topic} onChange={e => setTopic(e.target.value)} maxLength={240}
            placeholder="e.g. Three ways to get started" required={!source} />
        </label>
        <label className="grid gap-2 label">
          Notes (optional)
          <textarea className="field min-h-24 py-2" value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000}
            placeholder="Facts, the angle, or what readers should do next" />
        </label>
        {generationError ? <p role="alert" className="border-l-2 border-blush pl-3 text-sm">{generationError}</p> : null}
        {!configured ? <p className="text-sm text-muted">Image copy generation needs an OpenAI API key on the server.</p> : null}
        <button className="btn btn-primary self-start" disabled={!configured || generating || publishing || (!topic.trim() && !source)}>
          {generating ? "Generating…" : draft ? "Generate again" : "Generate infographic"}
        </button>
      </form>

      <section className="flex min-w-0 flex-col gap-4 border border-line bg-background p-5" aria-busy={generating || publishing}>
        <h2 className="text-lg font-semibold tracking-tight">Preview</h2>
        {draft ? <>
          <canvas ref={canvas} width={1200} height={1200} role="img" aria-label={describeInfographic(draft)}
            className="block aspect-square w-full border border-line bg-surface" />
          <button type="button" className="btn btn-secondary self-start" onClick={download} disabled={publishing}>Download PNG</button>
          <div className="grid gap-2">
            <label htmlFor="audience-target" className="label">Publish to</label>
            {target ? <Select id="audience-target" value={destination} onChange={id => { setDestination(id); setReview(false); }}
              options={targets.map(t => ({ value: t.id, label: `${t.label} · @${t.handle}` }))} />
              : <p className="text-sm text-muted">{connectionsError ? "Connected accounts couldn't load." : "Connect a supported account to publish here."}{" "}
                <Link href="/app/channels" className="font-medium text-accent underline">Open Channels</Link></p>}
          </div>
          <label className="grid gap-2 label">
            Caption{target ? ` (${captionLength}/${target.captionLimit})` : ""}
            <textarea className="field min-h-20 py-2" value={caption} maxLength={500} disabled={publishing}
              onChange={e => { setCaption(e.target.value); setReview(false); }} />
          </label>
          {publishError ? <p role="alert" className="border-l-2 border-blush pl-3 text-sm">{publishError}</p> : null}
          {postedUrl ? <p role="status" className="text-sm">Published.{" "}
            <a href={postedUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">View post</a></p>
            : review && target ? <div className="grid gap-3 border border-line bg-surface p-3">
              <p className="text-sm">Publish this image and caption publicly to @{target.handle} on {target.label}?</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={publishing || generating} onClick={publish}>{publishing ? "Posting…" : "Confirm publish"}</button>
                <button type="button" className="btn btn-secondary" disabled={publishing} onClick={() => setReview(false)}>Cancel</button>
              </div>
            </div> : <button type="button" className="btn btn-primary self-start" disabled={!canReview || generating || publishing} onClick={() => setReview(true)}>
              Review post
            </button>}
        </> : <div className="grid min-h-72 place-items-center border border-line bg-surface p-6 text-center text-sm text-muted">
          <p role="status">{generating ? "Writing and laying out the infographic…" : "Your infographic will appear here. Nothing is published until you confirm."}</p>
        </div>}
      </section>
    </div>
  );
}
