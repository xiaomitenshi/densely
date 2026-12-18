"use client";

import { Loader } from "@/components/brand/loader";
import Link from "next/link";
import { useActionState, useId, useRef, useState } from "react";
import type { BlogContent } from "@/lib/blog";
import { textToBlocks } from "@/lib/blog-text";
import { updateBlogPost, type EditState } from "../../actions";

type Section = { key: number; origin: number; heading: string; body: string; illustration: string };
type Initial = {
  title: string;
  description: string;
  hero: string;
  intro: string;
  cta: BlogContent["cta"];
  sections: Omit<Section, "key">[];
};

/**
 * Post editor. Section bodies are plain text: blank lines separate
 * paragraphs, lines starting with "- " make a list, "> " a pull quote.
 */
export function PostEditor({
  id,
  initial,
  heroImage,
  sectionImages,
}: {
  id: string;
  initial: Initial;
  heroImage: string | null;
  sectionImages: Record<string, string>;
}) {
  const [state, action, pending] = useActionState<EditState, FormData>(updateBlogPost, undefined);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [hero, setHero] = useState(initial.hero);
  const [intro, setIntro] = useState(initial.intro);
  const [cta, setCta] = useState(initial.cta);
  const nextKey = useRef(initial.sections.length);
  const [sections, setSections] = useState<Section[]>(initial.sections.map((s, i) => ({ ...s, key: i })));
  const [problem, setProblem] = useState<string | null>(null);

  const update = (key: number, patch: Partial<Section>) => setSections((ss) => ss.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (index: number, by: -1 | 1) =>
    setSections((ss) => {
      const next = [...ss];
      const [s] = next.splice(index, 1);
      next.splice(index + by, 0, s);
      return next;
    });
  const remove = (key: number) => setSections((ss) => ss.filter((s) => s.key !== key));
  const add = (index: number) =>
    setSections((ss) => {
      const next = [...ss];
      next.splice(index, 0, { key: nextKey.current++, origin: -1, heading: "", body: "", illustration: "" });
      return next;
    });

  const submit = (formData: FormData) => {
    if (!title.trim()) return setProblem("Add a title.");
    if (sections.length === 0) return setProblem("Keep at least one section.");
    if (sections.some((s) => !s.heading.trim() || textToBlocks(s.body).length === 0)) return setProblem("Every section needs a heading and some text.");
    setProblem(null);
    const content: BlogContent = {
      title,
      description,
      hero,
      intro,
      cta,
      sections: sections.map((s) => ({ heading: s.heading, blocks: textToBlocks(s.body), illustration: s.illustration })),
    };
    formData.set("id", id);
    formData.set("payload", JSON.stringify({ content, origins: sections.map((s) => s.origin) }));
    action(formData);
  };
  const error = problem ?? state?.error;

  return (
    <form action={submit} className="flex flex-col gap-6" aria-busy={pending}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Edit post</h1>
          <p className="mt-1 text-sm text-muted">Changes apply to the preview and the downloaded page. Illustrations stay with their sections.</p>
        </div>
        <Actions id={id} pending={pending} />
      </header>

      <Panel title="Post">
        <Field label="Title">{(fid) => <input id={fid} className="field" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Summary" hint="Shown under the title and in search results.">
          {(fid) => <textarea id={fid} className="field h-auto resize-y py-2" rows={2} maxLength={400} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <Field label="Introduction">
          {(fid) => <textarea id={fid} className="field h-auto resize-y py-2" rows={4} maxLength={3000} value={intro} onChange={(e) => setIntro(e.target.value)} />}
        </Field>
        <IllustrationBrief label="Cover illustration" value={hero} onChange={setHero} image={heroImage} />
      </Panel>

      <div className="flex flex-col gap-3">
        <h2 className="flex items-baseline gap-2 border-b border-line pb-2 text-sm font-semibold tracking-tight">
          Sections <span className="ml-auto text-xs font-normal text-muted">{sections.length}</span>
        </h2>
        <p className="text-xs text-muted">
          Blank lines separate paragraphs. Start lines with <code className="font-mono">- </code> for a list, or a paragraph with <code className="font-mono">&gt; </code> for a pull quote.
        </p>
        {sections.map((s, i) => (
          <Panel
            key={s.key}
            title={`Section ${i + 1}`}
            tools={
              <>
                <ToolButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)} d="M8 12V4M4.5 7.5 8 4l3.5 3.5" />
                <ToolButton label="Move down" disabled={i === sections.length - 1} onClick={() => move(i, 1)} d="M8 4v8M4.5 8.5 8 12l3.5-3.5" />
                <ToolButton label="Add a section below" onClick={() => add(i + 1)} d="M8 3.5v9M3.5 8h9" />
                <ToolButton label="Remove section" disabled={sections.length === 1} onClick={() => remove(s.key)} d="M4 4l8 8M12 4l-8 8" />
              </>
            }
          >
            <Field label="Heading">{(fid) => <input id={fid} className="field" maxLength={200} value={s.heading} onChange={(e) => update(s.key, { heading: e.target.value })} />}</Field>
            <Field label="Text">
              {(fid) => <textarea id={fid} className="field h-auto resize-y py-2 leading-relaxed" rows={Math.min(14, Math.max(5, s.body.split("\n").length + 1))} value={s.body} onChange={(e) => update(s.key, { body: e.target.value })} />}
            </Field>
            <IllustrationBrief
              label="Illustration"
              value={s.illustration}
              onChange={(v) => update(s.key, { illustration: v })}
              image={s.origin >= 0 ? (sectionImages[String(s.origin)] ?? null) : null}
            />
          </Panel>
        ))}
        <button
          type="button"
          onClick={() => add(sections.length)}
          className="inline-flex h-9 cursor-pointer items-center gap-2 self-start border border-dashed border-line px-3 text-sm hover:border-muted hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          Add section
        </button>
      </div>

      <Panel title="Call to action">
        <Field label="Heading">{(fid) => <input id={fid} className="field" maxLength={200} value={cta.heading} onChange={(e) => setCta({ ...cta, heading: e.target.value })} />}</Field>
        <Field label="Text">
          {(fid) => <textarea id={fid} className="field h-auto resize-y py-2" rows={2} maxLength={600} value={cta.text} onChange={(e) => setCta({ ...cta, text: e.target.value })} />}
        </Field>
        <Field label="Button label" hint="Links to your website.">
          {(fid) => <input id={fid} className="field" maxLength={40} value={cta.label} onChange={(e) => setCta({ ...cta, label: e.target.value })} />}
        </Field>
      </Panel>

      <footer className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-3 border border-line bg-background px-4 py-3">
        <span role="alert" className="flex items-center gap-2 text-sm">
          {error && (
            <>
              <span className="size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
              {error}
            </>
          )}
        </span>
        <Actions id={id} pending={pending} />
      </footer>
    </form>
  );
}

function Actions({ id, pending }: { id: string; pending: boolean }) {
  return (
    <div className="flex gap-2">
      <Link href={`/app/blog/${id}`} className="btn btn-secondary h-9 px-3 text-sm">
        Cancel
      </Link>
      <button className="btn btn-primary h-9 px-3 text-sm" disabled={pending}>
        {pending ? <><Loader className="text-[9px]" /> Saving…</> : "Save changes"}
      </button>
    </div>
  );
}

function Panel({ title, tools, children }: { title: string; tools?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-line bg-background" aria-label={title}>
      <header className="flex h-11 items-center justify-between gap-2 border-b border-line px-4">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        {tools && <div className="flex gap-1">{tools}</div>}
      </header>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** What a picture should show; used the next time illustrations are drawn. */
function IllustrationBrief({ label, value, onChange, image }: { label: string; value: string; onChange: (v: string) => void; image: string | null }) {
  const id = useId();
  return (
    <div className="flex gap-3 border border-dashed border-line p-3">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage public URL
        <img src={image} alt="" className="hidden aspect-video w-36 shrink-0 border border-line object-cover sm:block" />
      ) : (
        <span className="hidden aspect-video w-36 shrink-0 items-center justify-center border border-line bg-surface text-[11px] text-muted sm:flex">No picture yet</span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor={id} className="label">
          {label} <span className="font-normal text-muted">what it shows</span>
        </label>
        <textarea id={id} className="field h-auto resize-y py-2 text-sm" rows={2} maxLength={600} value={value} onChange={(e) => onChange(e.target.value)} />
        <p className="text-xs text-muted">Used the next time you redraw illustrations.</p>
      </div>
    </div>
  );
}

function ToolButton({ label, d, onClick, disabled }: { label: string; d: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-7 cursor-pointer items-center justify-center border border-line text-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );
}
