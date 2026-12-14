import { parseBrandKit } from "@/lib/brand-kit";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * The brand identity used on everything Zensely generates (blog pages etc.),
 * managed on /brand. The name is businesses.name. The logo is, by
 * businesses.logo_mode: the one detected in the brand kit (the default), an
 * uploaded one, or none.
 */
export type LogoMode = "detected" | "custom" | "none";
export type BrandIdentity = {
  name: string;
  logo: string | null; // what pages show
  mode: LogoMode;
  detectedLogo: string | null;
  customLogo: string | null;
};

const httpUrl = (v: string | null | undefined) => (v && /^https?:\/\//.test(v) ? v : null);

export function brandIdentity(business: Tables<"businesses">): BrandIdentity {
  const detectedLogo = httpUrl(parseBrandKit(business.brand_kit)?.logo);
  const customLogo = httpUrl(business.logo_url);
  const mode: LogoMode = business.logo_mode === "custom" || business.logo_mode === "none" ? business.logo_mode : "detected";
  const logo = mode === "none" ? null : mode === "custom" ? customLogo : detectedLogo;
  return { name: business.name, logo, mode, detectedLogo, customLogo };
}

export const LOGO_BUCKET = "brand-assets";
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const MAX_LOGO_BYTES = 1024 * 1024;
export const MAX_BRAND_NAME = 120;
