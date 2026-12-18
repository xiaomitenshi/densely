import { parseBlogContent, parseBlogImages, renderBlogHtml, slugify } from "@/lib/blog";
import { brandIdentity } from "@/lib/brand";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { websiteFromTouchpoints } from "@/lib/channels";
import { parseBrandStyle } from "@/lib/brand-style";
import { resolveBrandFonts } from "@/lib/fonts-catalog";
import { createClient } from "@/lib/supabase/server";

/** One of the user's posts rendered as its branded HTML page, or null (missing / not theirs / bad id). */
export async function loadBlogPost(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const [{ data: post }, business] = await Promise.all([
    supabase.from("blog_posts").select("*").eq("id", id).maybeSingle(), // RLS: own posts only
    getBusiness(),
  ]);
  if (!post || !business) return null;
  const content = parseBlogContent(post.content);
  if (!content) return null;
  const kit = parseBrandKit(business.brand_kit);
  const website = websiteFromTouchpoints(business.touchpoints);
  const images = parseBlogImages(post.images);
  const style = parseBrandStyle(business.brand_style);
  const identity = brandIdentity(business);
  const fonts = await resolveBrandFonts(business.brand_fonts, kit, style);
  return {
    post,
    images,
    content,
    kit,
    website,
    slug: slugify(content.title),
    html: renderBlogHtml({ content, businessName: business.name, logo: identity.logo, logoDark: identity.logoDark, kit, website, date: new Date(post.created_at), images, fonts, style }),
  };
}
