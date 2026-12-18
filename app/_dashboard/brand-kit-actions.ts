"use server";

import { refresh } from "next/cache";
import { getBusiness } from "@/lib/business";
import { brandIdentity, LOGO_BUCKET } from "@/lib/brand";
import { BRAND_KIT_SCHEMA, brandKitPrompt, kitBasis, kitFromAI, svgColors, type AIKit } from "@/lib/brand-kit-ai";
import { parseBrandFonts } from "@/lib/fonts";
import { findGoogleFont } from "@/lib/fonts-catalog";
import { generateStructured } from "@/lib/openai";
import { parseBrandKit, type BrandKit } from "@/lib/brand-kit";
import { websiteFromTouchpoints } from "@/lib/channels";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type BrandKitState = { error?: string; ok?: boolean } | undefined;

/** Reads the brand kit from the business's website and saves it on the business. */
export async function extractBrandKit(): Promise<BrandKitState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again." };

  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first." };
  const website = websiteFromTouchpoints(business.touchpoints);
  if (!website) return { error: "Add your website as a touchpoint to read your brand." };

  const { data, error } = await supabase.functions.invoke<{ ok: true; kit: BrandKit } | { ok: false; error: string; hint?: string }>(
    "link-preview",
    { body: { input: website, brand: true } },
  );
  if (error || !data) return { error: "We couldn't read your website right now. Please try again." };
  if (!data.ok) return { error: data.hint ? `${data.error} ${data.hint}` : data.error };
  const kit = parseBrandKit(data.kit);
  if (!kit) return { error: "We couldn't read your website right now. Please try again." };

  // RLS limits updates to the user's own row.
  const { error: saveError } = await supabase
    .from("businesses")
    .update({ brand_kit: kit as unknown as Json, brand_kit_at: new Date().toISOString() })
    .eq("id", business.id);
  if (saveError) return { error: "We couldn't save your brand kit. Please try again." };

  refresh();
  return { ok: true };
}

/**
 * Builds the brand kit with AI from whatever is available (logo, chosen
 * fonts, any partial kit, the business profile), for when the website can't
 * be read or there isn't one.
 */
export async function buildBrandKitWithAI(): Promise<BrandKitState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again." };
  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first." };

  const previous = parseBrandKit(business.brand_kit);
  const identity = brandIdentity(business);
  const logo = identity.logo;
  let logoImage: string | null = null;
  let logoSvgColors: string[] = [];
  if (logo && /\.svg(\?|$)/i.test(logo)) {
    // The model can't look at SVGs; read the colors from our own copy's code instead.
    const own = identity.logos.items.find((i) => i.path === identity.logos.light);
    if (own?.path.endsWith(".svg")) {
      const { data: file } = await supabase.storage.from(LOGO_BUCKET).download(own.path);
      if (file) logoSvgColors = svgColors(await file.text());
    }
  } else if (logo) {
    logoImage = logo;
  }

  const inputs = { business, previous, logoImage, logoSvgColors };
  const basis = kitBasis(inputs);
  const prompt = brandKitPrompt(inputs);
  let result = await generateStructured<AIKit>({ ...prompt, name: "brand_kit", schema: BRAND_KIT_SCHEMA, task: "build your brand kit" });
  if (!result.ok && logoImage) {
    // A logo URL OpenAI can't fetch shouldn't sink the whole kit.
    result = await generateStructured<AIKit>({ ...brandKitPrompt({ ...inputs, logoImage: null }), name: "brand_kit", schema: BRAND_KIT_SCHEMA, task: "build your brand kit" });
  }
  if (!result.ok) return { error: result.error };

  const chosen = parseBrandFonts(business.brand_fonts);
  const fonts = {
    headings: chosen.headings ?? (await findGoogleFont(result.data.fonts.headings)),
    body: chosen.body ?? (await findGoogleFont(result.data.fonts.body)),
  };
  const kit = kitFromAI(result.data, { previous, basis, fonts }, websiteFromTouchpoints(business.touchpoints));

  const { error } = await supabase
    .from("businesses")
    .update({ brand_kit: kit as unknown as Json, brand_kit_at: new Date().toISOString() })
    .eq("id", business.id);
  if (error) return { error: "We couldn't save your brand kit. Please try again." };
  refresh();
  return { ok: true };
}
