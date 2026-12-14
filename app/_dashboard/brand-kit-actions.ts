"use server";

import { refresh } from "next/cache";
import { getBusiness } from "@/lib/business";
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
