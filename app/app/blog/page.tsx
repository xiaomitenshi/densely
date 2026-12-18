import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { parseBlogContent, parseBlogImages, readingMinutes } from "@/lib/blog";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { openAIConfigured } from "@/lib/openai";
import { createClient } from "@/lib/supabase/server";
import { BlogSkeleton, BlogView, type Post } from "./blog-view";

export const metadata: Metadata = { title: "Blog" };

/**
 * Blog library. The newest post is featured, older ones are grouped by month,
 * and the composer sits in a side panel (stacked first on small screens).
 */
export default function BlogPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Blog</h1>
        <p className="text-sm text-muted">Posts written in your brand voice and styled as pages for your website.</p>
      </header>
      <Suspense fallback={<BlogSkeleton />}>
        <Blog />
      </Suspense>
    </>
  );
}

async function Blog() {
  const business = await getBusiness();
  if (!business) redirect("/app"); // finish onboarding first
  const kit = parseBrandKit(business.brand_kit);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("id, title, description, topic, created_at, content, images, images_status")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const posts: Post[] = data.map((p) => {
    const content = parseBlogContent(p.content);
    return {
      id: p.id,
      title: p.title,
      description: p.description,
      topic: p.topic,
      createdAt: new Date(p.created_at),
      minutes: content ? readingMinutes(content) : null,
      status: p.images_status,
      hero: parseBlogImages(p.images).hero?.url ?? null,
    };
  });
  return <BlogView posts={posts} kit={kit} configured={openAIConfigured()} />;
}
