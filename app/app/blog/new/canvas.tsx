"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Loader, PanelSkeleton } from "@/components/brand/loader";
import {
  activeAgents,
  addSection,
  discardCanvas,
  editDoc,
  editSection,
  removeSection,
  retryAgent,
  stopAgent,
  useCanvas,
  writeSection,
  type Agent,
  type Target,
} from "@/lib/blog-canvas-store";
import { textToBlocks } from "@/lib/blog-text";
import { saveCanvasPost } from "../actions";

const noop = () => () => {};
/** False during server render and hydration, true after: the draft lives in the browser. */
const useHydrated = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

/**
 * The writing canvas, inside the app shell. The agents run in
 * lib/blog-canvas-store.ts, so leaving this page doesn't stop them; the
 * sidebar shows their progress and links back here.
 */
export function Canvas() {
  const hydrated = useHydrated();
  const { request, doc, agents } = useCanvas();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!hydrated) return <PanelSkeleton title="New post" className="h-96" label="Opening the canvas" />;
  if (!request) {
    return (
      <p className="border border-line bg-background px-4 py-3 text-sm">
        No post in progress. Start one from the{" "}
        <Link href="/app/blog" className="underline underline-offset-4">
          Blog page
        </Link>
        .
      </p>
    );
  }

  const busyFor = (match: (t: Target) => boolean) =>
    agents.find((a) => match(a.target) && (a.status === "writing" || (a.status === "done" && !a.caught)));
  const planAgent = busyFor((t) => t.kind === "plan");
  const introAgent = busyFor((t) => t.kind === "intro");
  const ctaAgent = busyFor((t) => t.kind === "cta");
  const working = activeAgents({ request, doc, agents });
  const waiting = agents.filter((a) => a.status === "queued").length;

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const content = {
      title: doc.title,
      description: doc.description,
      hero: doc.hero,
      intro: doc.intro,
      sections: doc.sections.map((s) => ({ heading: s.heading, blocks: textToBlocks(s.body), illustration: s.illustration })),
      cta: doc.cta,
    };
    const result = await saveCanvasPost(request, content);
    if ("id" in result) {
      discardCanvas();
      return router.push(`/app/blog/${result.id}`);
    }
    setSaveError(result.error);
    setSaving(false);
  };

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[32rem] flex-col border border-line bg-background md:h-[calc(100dvh-4rem)]">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2.5">
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">New post</span> <span className="text-muted">· {request.topic}</span>
        </span>
        <span className="flex items-center gap-2 text-xs text-muted" role="status">
          {working.length > 0 ? (
            <>
              <Loader className="text-[8px] text-foreground" />
              {working.length - waiting} writing{waiting > 0 && ` · ${waiting} waiting`} · keeps going if you leave
            </>
          ) : (
            "All parts written · edit anything"
          )}
        </span>
        {saveError && (
          <span role="alert" className="max-w-xs truncate text-xs" title={saveError}>
            {saveError}
          </span>
        )}
        <button
          type="button"
          className="btn btn-secondary h-8 px-3 text-xs"
          onClick={() => {
            discardCanvas();
            router.push("/app/blog");
          }}>
          Discard
        </button>
        <button type="button" className="btn btn-primary h-8 px-4 text-sm" onClick={save} disabled={saving || working.length > 0}>
          {saving ? (
            <>
              <Loader className="text-[9px]" /> Saving…
            </>
          ) : (
            "Save post"
          )}
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-h-0 overflow-y-auto bg-surface px-3 py-6 sm:px-6">
          <article className="mx-auto flex max-w-3xl flex-col gap-2 border border-line bg-background px-6 py-10 shadow-block sm:px-12">
            <Slot agent={planAgent}>
              <Editable
                value={doc.title}
                placeholder="Title"
                busy={!!planAgent}
                onChange={(v) => editDoc({ title: v })}
                className="text-3xl leading-tight font-semibold tracking-tight"
              />
              <Editable
                value={doc.description}
                placeholder="Summary"
                busy={!!planAgent}
                onChange={(v) => editDoc({ description: v })}
                className="text-lg text-muted"
              />
              <Note label="Cover illustration" value={doc.hero} busy={!!planAgent} onChange={(v) => editDoc({ hero: v })} />
            </Slot>

            <Slot agent={introAgent}>
              {!doc.intro && !introAgent ? (
                <p className="text-sm text-muted">{planAgent ? "The intro is written after the outline." : "Introduction"}</p>
              ) : (
                <Editable
                  value={doc.intro}
                  placeholder="Introduction"
                  busy={!!introAgent}
                  onChange={(v) => editDoc({ intro: v })}
                  className="leading-relaxed"
                />
              )}
            </Slot>

            {doc.sections.map((s, i) => {
              const agent = busyFor((t) => t.kind === "section" && t.key === s.key);
              const busy = !!agent || !!planAgent;
              return (
                <Slot key={s.key} agent={agent}>
                  <div className="group/section mt-6 flex flex-col gap-2">
                    <div className="flex items-start gap-2">
                      <Editable
                        value={s.heading}
                        placeholder={`Section ${i + 1} heading`}
                        busy={!!planAgent}
                        onChange={(v) => editSection(s.key, { heading: v })}
                        className="flex-1 text-xl font-semibold tracking-tight"
                      />
                      {!busy && (
                        <span className="flex shrink-0 gap-1 opacity-0 group-hover/section:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            className="btn btn-secondary h-7 px-2 text-xs"
                            onClick={() => writeSection(s.key)}
                            disabled={!s.heading.trim()}>
                            {s.body ? "Rewrite" : "Write"}
                          </button>
                          <button type="button" className="btn btn-secondary h-7 px-2 text-xs" onClick={() => removeSection(s.key)}>
                            Remove
                          </button>
                        </span>
                      )}
                    </div>
                    <Note label="Brief" value={s.brief} busy={!!planAgent} onChange={(v) => editSection(s.key, { brief: v })} />
                    <Note label="Illustration" value={s.illustration} busy={!!planAgent} onChange={(v) => editSection(s.key, { illustration: v })} />
                    {!planAgent && !s.body && !agent ? (
                      <p className="text-sm text-muted">
                        {agents.some((a) => a.id === `s-${s.key}` && a.status === "queued") ? "Waiting for a writer…" : "No text yet."}
                      </p>
                    ) : (
                      <Editable
                        value={s.body}
                        placeholder="Section text"
                        busy={!!agent}
                        onChange={(v) => editSection(s.key, { body: v })}
                        className="leading-relaxed"
                      />
                    )}
                  </div>
                </Slot>
              );
            })}

            {!planAgent && doc.sections.length > 0 && (
              <button type="button" className="mt-4 self-start text-sm text-accent underline-offset-4 hover:underline" onClick={addSection}>
                + Add a section
              </button>
            )}

            {(doc.cta.heading || ctaAgent || (!planAgent && doc.sections.length > 0)) && (
              <Slot agent={ctaAgent}>
                <div className="mt-8 flex flex-col gap-2 border border-line bg-surface p-5">
                  <Editable
                    value={doc.cta.heading}
                    placeholder="Call to action heading"
                    busy={!!ctaAgent}
                    onChange={(v) => editDoc({ cta: { ...doc.cta, heading: v } })}
                    className="font-semibold tracking-tight"
                  />
                  <Editable
                    value={doc.cta.text}
                    placeholder="One or two sentences"
                    busy={!!ctaAgent}
                    onChange={(v) => editDoc({ cta: { ...doc.cta, text: v } })}
                    className="text-sm text-muted"
                  />
                  <span className="btn btn-primary self-start px-0">
                    <Editable
                      value={doc.cta.label}
                      placeholder="Button"
                      busy={!!ctaAgent}
                      onChange={(v) => editDoc({ cta: { ...doc.cta, label: v } })}
                      className="px-3 text-center"
                      single
                    />
                  </span>
                </div>
              </Slot>
            )}
          </article>
        </div>

        <aside className="hidden min-h-0 flex-col overflow-y-auto border-l border-line lg:flex" aria-label="Agents">
          <header className="border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold tracking-tight">Agents</h2>
            <p className="text-xs text-muted">Each writes one part. Stop one to edit its part now.</p>
          </header>
          <ul className="flex flex-col">
            {agents.map((a) => {
              const typing = a.status === "writing" || (a.status === "done" && !a.caught);
              return (
                <li key={a.id} className="flex items-center gap-3 border-b border-line px-4 py-3">
                  <Avatar agent={a} active={typing} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{a.label}</span>
                    <span className="truncate text-xs text-muted" title={a.error}>
                      {typing
                        ? "Writing…"
                        : a.status === "queued"
                          ? "Waiting"
                          : a.status === "done"
                            ? "Done"
                            : a.status === "stopped"
                              ? "Stopped"
                              : a.error}
                    </span>
                  </span>
                  {(a.status === "writing" || a.status === "queued") && (
                    <button type="button" className="btn btn-secondary h-7 px-2 text-xs" onClick={() => stopAgent(a.id)}>
                      Stop
                    </button>
                  )}
                  {(a.status === "error" || a.status === "stopped") && (
                    <button type="button" className="btn btn-secondary h-7 px-2 text-xs" onClick={() => retryAgent(a.id)}>
                      Retry
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}

/** A part of the canvas; while an agent writes it, it carries the agent's color and badge. */
function Slot({ agent, children }: { agent?: Agent; children: React.ReactNode }) {
  return (
    <div
      className={`relative -mx-3 border-l-2 px-3 py-1 ${agent ? "" : "border-transparent"}`}
      style={agent ? { borderColor: agent.color, background: `${agent.color}0d` } : undefined}>
      {agent && (
        <span className="absolute -top-3 right-2 flex items-center gap-1.5 border border-line bg-background px-1.5 py-0.5 text-[10px] font-medium">
          <Avatar agent={agent} active small />
          {agent.label} · writing
        </span>
      )}
      {children}
    </div>
  );
}

export function Avatar({ agent, active, small }: { agent: Agent; active: boolean; small?: boolean }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center rounded-full font-semibold text-white ${small ? "size-4 text-[7px]" : "size-7 text-[10px]"}`}
      style={{ background: agent.color, opacity: agent.status === "stopped" || agent.status === "error" ? 0.5 : 1 }}
      aria-hidden="true">
      {agent.short}
      {active && !small && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background bg-[#10b981]" />}
    </span>
  );
}

/** Text that types while an agent writes it, and is edited in place otherwise. */
function Editable({
  value,
  onChange,
  busy,
  placeholder,
  className = "",
  single,
}: {
  value: string;
  onChange: (v: string) => void;
  busy: boolean;
  placeholder: string;
  className?: string;
  single?: boolean;
}) {
  if (busy) {
    return (
      <div className={`whitespace-pre-wrap ${className}`}>
        {value}
        <span className="type-caret" aria-hidden="true" />
      </div>
    );
  }
  return (
    <textarea
      value={value}
      placeholder={placeholder}
      aria-label={placeholder}
      rows={1}
      onChange={(e) => onChange(single ? e.target.value.replace(/\n/g, " ") : e.target.value)}
      className={`field-sizing-content w-full resize-none bg-transparent placeholder:text-muted/60 focus:bg-surface/60 focus:outline-none ${className}`}
    />
  );
}

function Note({ label, value, busy, onChange }: { label: string; value: string; busy: boolean; onChange: (v: string) => void }) {
  if (!value && busy) return null;
  return (
    <div className="flex items-start gap-2 border-l-2 border-line pl-3 text-xs text-muted">
      <span className="shrink-0 pt-px font-medium text-foreground">{label}</span>
      <Editable value={value} placeholder={`${label} note`} busy={busy} onChange={onChange} className="text-xs text-muted" />
    </div>
  );
}
