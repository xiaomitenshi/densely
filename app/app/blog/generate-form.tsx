"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/select";
import { BLOG_LENGTHS } from "@/lib/blog";
import { parseBlogRequest } from "@/lib/blog-request";
import { IllustrationOptions } from "./illustration-options";
import { startCanvas } from "@/lib/blog-canvas-store";

/** Topic + notes + length → the canvas, where agents write the post in the brand's voice. */
export function GenerateForm({ configured, hasKit }: { configured: boolean; hasKit: boolean }) {
  const [length, setLength] = useState("medium");
  const [style, setStyle] = useState<string>("characters");
  const [count, setCount] = useState("3");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const start = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = parseBlogRequest(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.ok) return setError(parsed.error);
    setError(null);
    setPending(true);
    // The agents start now and keep writing while you browse; the canvas shows them.
    startCanvas(parsed.value);
    router.push("/app/blog/new");
  };

  return (
    <section className="relative border border-line bg-background shadow-block-sm" aria-labelledby="new-post">
      <span className="absolute -top-1.5 -right-1.5 size-3 rounded-full bg-blush" aria-hidden="true" />
      <header className="flex flex-col gap-0.5 border-b border-line px-4 py-3">
        <h2 id="new-post" className="text-sm font-semibold tracking-tight">
          New post
        </h2>
        <p className="text-xs text-muted">
          {hasKit ? "Uses your brand kit's voice and style." : "No brand kit yet, so posts use a neutral voice and style."}
        </p>
      </header>

      {!configured && (
        <p className="flex items-start gap-3 border-b border-line px-4 py-3 text-sm">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          <span>
            Writing isn&apos;t set up yet.{" "}
            <span className="text-muted">
              Add <code className="font-mono text-xs">OPENAI_API_KEY</code> to the server environment (
              <code className="font-mono text-xs">.env.local</code>) and restart.
            </span>
          </span>
        </p>
      )}

      <form onSubmit={start} className="flex flex-col gap-4 p-4" aria-busy={pending}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="topic" className="label">
            Topic
          </label>
          <input
            id="topic"
            name="topic"
            required
            minLength={3}
            maxLength={200}
            placeholder="e.g. How to choose running shoes for winter"
            className="field"
            disabled={!configured || pending}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="length" className="label">
            Length
          </label>
          <Select id="length" value={length} onChange={setLength} options={BLOG_LENGTHS} />
          <input type="hidden" name="length" value={length} />
        </div>
        <IllustrationOptions idPrefix="new" style={style} count={count} onStyle={setStyle} onCount={setCount} disabled={!configured || pending} />
        <input type="hidden" name="style" value={style} />
        <input type="hidden" name="count" value={count} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="notes" className="label">
            Notes <span className="font-normal text-muted">optional</span>
          </label>
          <textarea
            id="notes"
            name="notes"
            maxLength={1000}
            rows={3}
            placeholder="Points to cover, products to mention, keywords, who it's for…"
            className="field h-auto resize-y py-2"
            disabled={!configured || pending}
          />
        </div>
        <div className="flex flex-col gap-2">
          <button className="btn btn-primary w-full" disabled={!configured || pending}>
            {pending ? "Opening the canvas…" : "Write with agents"}
          </button>
          {error && !pending && (
            <span role="alert" className="flex items-start gap-2 text-sm">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
              {error}
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
