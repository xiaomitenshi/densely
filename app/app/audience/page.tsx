import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { parseBrandKit } from "@/lib/brand-kit";
import { parseBrandStyle } from "@/lib/brand-style";
import { getBusiness } from "@/lib/business";
import { openAIConfigured } from "@/lib/openai";
import { brandPalettes } from "@/lib/palette";
import { getPublishTargets } from "@/lib/publishing";
import { createClient } from "@/lib/supabase/server";
import { AudienceSkeleton } from "./panels";
import { AudienceStudio } from "./studio";

export const metadata: Metadata = { title: "Audience" };

export default function AudiencePage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Audience</h1>
        <p className="text-sm text-muted">Turn a blog post or an idea into an infographic in your brand colors, ready to share.</p>
      </header>
      <Suspense fallback={<AudienceSkeleton />}>
        <Audience />
      </Suspense>
    </>
  );
}

async function Audience() {
  const business = await getBusiness();
  if (!business) redirect("/app");
  const supabase = await createClient();
  const [connections, posts] = await Promise.all([
    getPublishTargets(),
    supabase.from("blog_posts").select("id, title").order("created_at", { ascending: false }).limit(25),
  ]);
  const kit = parseBrandKit(business.brand_kit);
  const palette = kit ? brandPalettes(kit, parseBrandStyle(business.brand_style).colors).light : { bg: "#ffffff", text: "#0b0a10", accent: "#5e17eb" };
  return <AudienceStudio brand={business.name} palette={palette} configured={openAIConfigured()} targets={connections.targets}
    connectionsError={connections.error} postsError={Boolean(posts.error)} posts={posts.data ?? []} />;
}
