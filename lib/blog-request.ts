import { BLOG_LENGTHS, ILLUSTRATION_STYLES, MAX_ILLUSTRATIONS, type BlogLength, type IllustrationStyle } from "@/lib/blog";

/** A request to write a post, as the form sends it. */
export type BlogRequest = { topic: string; notes: string; length: BlogLength; style: IllustrationStyle; count: number };

/** Validates the generate form's fields (shared by the browser and the server). */
export function parseBlogRequest(raw: Record<string, unknown>): { ok: true; value: BlogRequest } | { ok: false; error: string } {
  const topic = String(raw.topic ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const notes = String(raw.notes ?? "").trim();
  if (topic.length < 3) return { ok: false, error: "Describe the topic in a few words." };
  if (topic.length > 200) return { ok: false, error: "Keep the topic under 200 characters." };
  if (notes.length > 1000) return { ok: false, error: "Keep notes under 1,000 characters." };
  const length = BLOG_LENGTHS.find((l) => l.value === raw.length)?.value ?? "medium";
  const style = ILLUSTRATION_STYLES.find((s) => s.value === raw.style)?.value ?? "characters";
  const n = Number(raw.count);
  const count = Number.isInteger(n) && n >= 0 && n <= MAX_ILLUSTRATIONS ? n : 3;
  return { ok: true, value: { topic, notes, length, style, count } };
}
