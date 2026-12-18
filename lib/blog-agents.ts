import { BLOG_LENGTHS, type BlogBlock } from "@/lib/blog";
import type { BlogRequest } from "@/lib/blog-request";

/**
 * The canvas writes a post with several agents: a planner streams the
 * outline, then an intro writer, one writer per section and a closer (the
 * call to action) work in parallel, each on its own part. These are the
 * schemas and the per-part task added to the brand prompt (lib/blog.ts).
 */
export type AgentKind = "plan" | "intro" | "section" | "cta";
export type PlanSection = { heading: string; brief: string; illustration: string };
export type Plan = { title: string; description: string; hero: string; sections: PlanSection[] };

const BLOCKS = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["type", "text", "items"],
    properties: {
      type: { type: "string", enum: ["paragraph", "list", "quote"] },
      text: { type: "string", description: "Paragraph or quote text; for a list, a short lead-in (may be empty)." },
      items: { type: "array", items: { type: "string" }, description: "List items; empty unless type is list." },
    },
  },
};

export const AGENT_SCHEMAS: Record<AgentKind, object> = {
  plan: {
    type: "object",
    additionalProperties: false,
    required: ["title", "description", "hero", "sections"],
    properties: {
      title: { type: "string", description: "Headline, under 90 characters, no clickbait." },
      description: { type: "string", description: "Meta description, under 155 characters." },
      hero: { type: "string", description: "Brief for the cover illustration: the post's main idea as one scene, 1-3 sentences." },
      sections: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["heading", "brief", "illustration"],
          properties: {
            heading: { type: "string" },
            brief: { type: "string", description: "What this section covers and the points it makes, 1-2 sentences, for its writer." },
            illustration: { type: "string", description: "Brief for an illustration of this section, 1-3 sentences." },
          },
        },
      },
    },
  },
  intro: { type: "object", additionalProperties: false, required: ["intro"], properties: { intro: { type: "string" } } },
  section: { type: "object", additionalProperties: false, required: ["blocks"], properties: { blocks: BLOCKS } },
  cta: {
    type: "object",
    additionalProperties: false,
    required: ["heading", "text", "label"],
    properties: {
      heading: { type: "string" },
      text: { type: "string" },
      label: { type: "string", description: "Button label, 2-4 words." },
    },
  },
};

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The outline as the browser sends it back (the user may have edited it). */
export function parsePlan(value: unknown): Plan | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const sections = (Array.isArray(v.sections) ? v.sections : []).slice(0, 12).map((s) => {
    const sec = (s ?? {}) as Record<string, unknown>;
    return { heading: clip(sec.heading, 200), brief: clip(sec.brief, 600), illustration: clip(sec.illustration, 600) };
  });
  return { title: clip(v.title, 200), description: clip(v.description, 400), hero: clip(v.hero, 600), sections };
}

/** What each agent is told, on top of the brand's instructions. */
export function agentTask(kind: AgentKind, req: BlogRequest, plan: Plan | null, index = 0): string {
  const size = BLOG_LENGTHS.find((l) => l.value === req.length) ?? BLOG_LENGTHS[1];
  const outline = plan
    ? [`Title: ${plan.title}`, ...plan.sections.map((s, i) => `Section ${i + 1}: ${s.heading}${s.brief ? ` (${s.brief})` : ""}`)].join("\n")
    : "";
  const team =
    "You are one of several writers working on this post at the same time, each on one part. Write only your part, in the brand's voice, and don't repeat what the other parts cover.";
  if (kind === "plan") {
    return `You are the planner. Plan the post: a title, a meta description, a cover illustration brief, and ${size.sections} sections, each with a heading, a 1-2 sentence brief for its writer, and an illustration brief. Don't write the body; other writers will.`;
  }
  if (kind === "intro") {
    return `${team}\nYour part: the opening paragraph (60-110 words). State what the reader will get. Don't use the title as the first words.\n\nThe outline:\n${outline}`;
  }
  if (kind === "cta") {
    return `${team}\nYour part: the call to action at the end: a short heading, one or two sentences, and a button label of 2-4 words, fitting the business's goals.\n\nThe outline:\n${outline}`;
  }
  const sec = plan?.sections[index];
  const words = Math.max(90, Math.round((size.words - 160) / Math.max(1, plan?.sections.length ?? 3)));
  return `${team}\nYour part: the body of section ${index + 1}, "${sec?.heading ?? ""}"${sec?.brief ? `, which should cover: ${sec.brief}` : ""}. About ${words} words. Don't repeat the heading. Use paragraphs, and a list or a pull quote only where it helps.\n\nThe outline:\n${outline}`;
}

/** A section's blocks streamed so far, keeping only the ones with content. */
export function partialBlocks(value: unknown): BlogBlock[] {
  const blocks = (value as { blocks?: unknown[] } | null)?.blocks;
  if (!Array.isArray(blocks)) return [];
  return blocks.flatMap((b) => {
    const blk = (b ?? {}) as Record<string, unknown>;
    const type = blk.type === "list" || blk.type === "quote" ? blk.type : "paragraph";
    const text = typeof blk.text === "string" ? blk.text : "";
    const items = Array.isArray(blk.items) ? blk.items.filter((i): i is string => typeof i === "string") : [];
    return text || items.length ? [{ type, text, items }] : [];
  });
}
