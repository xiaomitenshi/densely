"use server";

import { refresh } from "next/cache";
import { LOGO_BUCKET, MAX_BRAND_NAME } from "@/lib/brand";
import { getBusiness } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";

export type BrandState = { error?: string; saved?: boolean } | undefined;

/**
 * Saves the brand name and which logo to use. An uploaded logo is sent by
 * the browser straight to Storage (own folder only, by policy); here we only
 * accept a path inside the user's folder and derive its public URL ourselves.
 */
export async function saveBrand(_: BrandState, formData: FormData): Promise<BrandState> {
  const name = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim();
  const mode = String(formData.get("mode") ?? "");
  const uploaded = String(formData.get("logo_path") ?? "");
  if (!name) return { error: "Add your brand name." };
  if (name.length > MAX_BRAND_NAME) return { error: `Keep the name under ${MAX_BRAND_NAME} characters.` };
  if (mode !== "detected" && mode !== "custom" && mode !== "none") return { error: "Choose a logo option." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your session has expired. Please sign in again." };
  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first." };

  let logo_url = business.logo_url;
  let logo_path = business.logo_path;
  if (uploaded && uploaded !== business.logo_path) {
    if (!new RegExp(`^${userId}/logo-[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(uploaded)) return { error: "That upload isn't valid. Please upload the logo again." };
    logo_path = uploaded;
    logo_url = supabase.storage.from(LOGO_BUCKET).getPublicUrl(uploaded).data.publicUrl;
  }
  if (mode === "custom" && !logo_url) return { error: "Upload a logo first, or pick another option." };

  const { error } = await supabase.from("businesses").update({ name, logo_mode: mode, logo_url, logo_path }).eq("id", business.id);
  if (error) return { error: "We couldn't save your brand. Please try again." };
  // The previous upload is no longer referenced.
  if (business.logo_path && business.logo_path !== logo_path) await supabase.storage.from(LOGO_BUCKET).remove([business.logo_path]);
  refresh();
  return { saved: true };
}
