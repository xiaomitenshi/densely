"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  BLOG_LENGTHS,
  BLOG_SCHEMA,
  ILLUSTRATION_STYLES,
  MAX_ILLUSTRATIONS,
  blogPrompt,
  illustrationJobs,
  illustrationPrompt,
  parseBlogContent,
  parseBlogImages,
  type BlogContent,
  type BlogImage,
  type BlogImages,
  type BlogLength,
  type IllustrationStyle,
} from "@/lib/blog";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { generateImage, generateStructured } from "@/lib/openai";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Fields = { topic: string; notes: string; length: string; style: string; count: string };
export type GenerateState = { error?: string; fields?: Fields } | undefined;

const parseStyle = (v: unknown): IllustrationStyle | null => ILLUSTRATION_STYLES.find((s) => s.value === v)?.value ?? null;
const parseCount = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= MAX_ILLUSTRATIONS ? n : null;
};

/** Writes a post with OpenAI in the brand's voice, saves it, and opens it. */
export async function generateBlogPost(_: GenerateState, formData: FormData): Promise<GenerateState> {
  const topic = String(formData.get("topic") ?? "").replace(/\s+/g, " ").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const lengthRaw = String(formData.get("length") ?? "medium");
  const style = parseStyle(formData.get("style")) ?? "characters";
  const count = parseCount(formData.get("count")) ?? 3;
  const fields: Fields = { topic, notes, length: lengthRaw, style, count: String(count) };
  if (topic.length < 3) return { error: "Describe the topic in a few words.", fields };
  if (topic.length > 200) return { error: "Keep the topic under 200 characters.", fields };
  if (notes.length > 1000) return { error: "Keep notes under 1,000 characters.", fields };
  const length: BlogLength = BLOG_LENGTHS.some((l) => l.value === lengthRaw) ? (lengthRaw as BlogLength) : "medium";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again.", fields };
  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first.", fields };

  const kit = parseBrandKit(business.brand_kit);
  const { instructions, input } = blogPrompt({ business, kit, topic, notes, length, style });
  const result = await generateStructured<BlogContent>({ instructions, input, name: "blog_post", schema: BLOG_SCHEMA });
  if (!result.ok) return { error: result.error, fields };
  const content = parseBlogContent(result.data);
  if (!content) return { error: "The generated post was incomplete. Please try again.", fields };

  const { data, error } = await supabase
    .from("blog_posts")
    .insert({
      topic,
      title: content.title,
      description: content.description,
      content: content as unknown as Json,
      model: result.model,
      illustration_style: style,
      illustration_count: count,
      images_status: count === 0 ? "done" : "pending",
    })
    .select("id")
    .single();
  if (error) return { error: "We couldn't save the post. Please try again.", fields };

  redirect(`/blog/${data.id}`);
}

export async function deleteBlogPost(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  // RLS: own posts only. Remove the post's illustrations from storage too.
  const { data: post } = await supabase.from("blog_posts").select("images").eq("id", id).maybeSingle();
  await supabase.from("blog_posts").delete().eq("id", id);
  const paths = imagePaths(parseBlogImages(post?.images));
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  refresh();
  redirect("/blog");
}

/* -------------------------------------------------------------------------- */
/* Illustrations                                                              */
/* -------------------------------------------------------------------------- */

const BUCKET = "blog-images";

const imagePaths = (images: BlogImages) =>
  [images.hero, ...Object.values(images.sections ?? {})].filter((i): i is BlogImage => !!i).map((i) => i.path);

export type IllustrateState = { error?: string; ok?: boolean } | undefined;

/**
 * Draws the post's illustrations (hero + up to two sections) with the OpenAI
 * image model in the brand's palette, uploads them to the `blog-images`
 * bucket and saves them on the post. Runs automatically once after a post is
 * created (status "pending"); `force` redraws them.
 */
export async function illustrateBlogPost(
  postId: string,
  force: boolean,
  options?: { style?: string; count?: number },
): Promise<IllustrateState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your session has expired. Please sign in again." };

  // Claim the post so two tabs don't draw it twice.
  const style = parseStyle(options?.style);
  const count = parseCount(options?.count);
  let claim = supabase
    .from("blog_posts")
    .update({ images_status: "working", ...(style && { illustration_style: style }), ...(count !== null && { illustration_count: count }) })
    .eq("id", postId);
  if (!force) claim = claim.eq("images_status", "pending");
  const { data: post } = await claim.select("id, content, images, illustration_style, illustration_count").maybeSingle();
  if (!post) {
    refresh(); // already drawn or in progress elsewhere: show the current state
    return { ok: true };
  }

  const business = await getBusiness();
  const content = parseBlogContent(post.content);
  if (!business || !content) {
    await supabase.from("blog_posts").update({ images_status: "failed" }).eq("id", postId);
    return { error: "This post can't be illustrated." };
  }
  const kit = parseBrandKit(business.brand_kit);
  const artStyle = parseStyle(post.illustration_style) ?? "flat";
  const jobs = illustrationJobs(content, post.illustration_count);
  const previous = parseBlogImages(post.images);

  if (jobs.length === 0) {
    // "None": the page uses the brand pattern. Drop any old pictures.
    await supabase.from("blog_posts").update({ images: {}, images_status: "done" }).eq("id", postId);
    const old = imagePaths(previous);
    if (old.length) await supabase.storage.from(BUCKET).remove(old);
    refresh();
    return { ok: true };
  }

  // Three at a time: fast enough, and gentle on image rate limits.
  type Drawn = { job: (typeof jobs)[number]; image?: BlogImage; error?: string };
  const drawn: Drawn[] = [];
  for (let i = 0; i < jobs.length; i += 3) {
    drawn.push(
      ...(await Promise.all(
        jobs.slice(i, i + 3).map(async (job): Promise<Drawn> => {
          const image = await generateImage(illustrationPrompt(job.brief, kit, artStyle, job.key === "hero"), job.key === "hero" ? "high" : "medium");
          if (!image.ok) return { job, error: image.error };
          const path = `${userId}/${postId}/${crypto.randomUUID()}.webp`;
          const { error } = await supabase.storage.from(BUCKET).upload(path, image.bytes, { contentType: "image/webp" });
          if (error) return { job, error: "Couldn't save an illustration." };
          const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
          return { job, image: { url: data.publicUrl, alt: job.brief.slice(0, 200), path } };
        }),
      )),
    );
  }

  const images: BlogImages = { sections: {} };
  for (const d of drawn) {
    if (!d.image) continue;
    if (d.job.key === "hero") images.hero = d.image;
    else images.sections![String(d.job.key)] = d.image;
  }
  const failure = drawn.find((d) => d.error);
  const any = imagePaths(images).length > 0;
  if (!any) images.error = failure?.error ?? "Couldn't draw the illustrations.";

  const { error } = await supabase
    .from("blog_posts")
    .update({
      // Keep the old set if a redraw failed completely.
      images: (any || !force ? images : { ...previous, error: images.error }) as unknown as Json,
      images_status: any || (force && imagePaths(previous).length > 0) ? "done" : "failed",
    })
    .eq("id", postId);
  if (!error && any && force) {
    const old = imagePaths(previous);
    if (old.length) await supabase.storage.from(BUCKET).remove(old);
  }
  refresh();
  return any ? { ok: true } : { error: images.error };
}

/* -------------------------------------------------------------------------- */
/* Editing                                                                    */
/* -------------------------------------------------------------------------- */

export type EditState = { error?: string } | undefined;

/**
 * Saves edited text. `origins[i]` is the original index of section i (or -1
 * for a new one), so section illustrations follow their sections when they're
 * reordered, and pictures of removed sections are deleted.
 */
export async function updateBlogPost(_: EditState, formData: FormData): Promise<EditState> {
  const id = String(formData.get("id") ?? "");
  let payload: { content?: unknown; origins?: unknown };
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return { error: "We couldn't read your changes. Please try again." };
  }
  const submitted = (payload.content as { sections?: unknown[] } | undefined)?.sections?.length ?? 0;
  const content = parseBlogContent(payload.content);
  if (!content) return { error: "The post needs a title and at least one section." };
  if (content.sections.length !== submitted) return { error: "Every section needs a heading and some text." };
  const origins = Array.isArray(payload.origins) ? payload.origins.map(Number) : [];

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again." };
  const { data: post } = await supabase.from("blog_posts").select("images").eq("id", id).maybeSingle(); // RLS: own posts
  if (!post) return { error: "This post no longer exists." };

  const previous = parseBlogImages(post.images);
  const sections: Record<string, BlogImage> = {};
  content.sections.forEach((_, i) => {
    const img = previous.sections?.[String(origins[i])];
    if (img) sections[String(i)] = img;
  });
  const images: BlogImages = { hero: previous.hero, sections, error: previous.error };
  const kept = new Set(imagePaths(images));
  const removed = imagePaths(previous).filter((p) => !kept.has(p));

  const { error } = await supabase
    .from("blog_posts")
    .update({ title: content.title, description: content.description, content: content as unknown as Json, images: images as unknown as Json })
    .eq("id", id);
  if (error) return { error: "We couldn't save your changes. Please try again." };
  if (removed.length) await supabase.storage.from(BUCKET).remove(removed);
  refresh();
  redirect(`/blog/${id}`);
}
