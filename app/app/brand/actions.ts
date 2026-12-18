"use server";

import { refresh } from "next/cache";
import { LOGO_BUCKET, LOGO_PATH, MAX_BRAND_NAME, MAX_LOGOS, parseBrandLogos, svgProblem, type LogoItem } from "@/lib/brand";
import { getBusiness } from "@/lib/business";
import { parseBrandStyle } from "@/lib/brand-style";
import { FONT_ROLES, parseGoogleFont, type BrandFonts } from "@/lib/fonts";
import { findGoogleFont, googleCatalog } from "@/lib/fonts-catalog";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type BrandState = { error?: string; saved?: boolean } | undefined;

/**
 * Saves the brand: name, logo library + light/dark choice, fonts and style.
 * Logos are uploaded by the browser straight to Storage (own folder only, by
 * policy); here we only accept paths inside the user's folder, check new
 * SVGs, derive the public URLs ourselves and delete files dropped from the library.
 */
export async function saveBrand(_: BrandState, formData: FormData): Promise<BrandState> {
  const name = String(formData.get("name") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!name) return { error: "Add your brand name." };
  if (name.length > MAX_BRAND_NAME) return { error: `Keep the name under ${MAX_BRAND_NAME} characters.` };
  const fonts = await readFonts(String(formData.get("fonts") ?? "{}"));
  if (!fonts) return { error: "One of the fonts isn't on Google Fonts. Pick it again." };
  let style;
  try {
    style = parseBrandStyle(JSON.parse(String(formData.get("style") ?? "{}")));
  } catch {
    style = parseBrandStyle({});
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { error: "Your session has expired. Please sign in again." };
  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first." };

  // The logo library: only files in the user's own folder; URLs derived here.
  let sent: { items?: { path?: unknown; name?: unknown }[]; light?: unknown; dark?: unknown };
  try {
    sent = JSON.parse(String(formData.get("logos") ?? "{}"));
  } catch {
    return { error: "Your logos couldn't be read. Please try again." };
  }
  const before = parseBrandLogos(business);
  const items: LogoItem[] = [];
  for (const raw of (Array.isArray(sent.items) ? sent.items : []).slice(0, MAX_LOGOS)) {
    const path = typeof raw?.path === "string" ? raw.path : "";
    if (!LOGO_PATH.test(path) || !path.startsWith(`${userId}/`) || items.some((i) => i.path === path)) {
      return { error: "One of the logos isn't valid. Please upload it again." };
    }
    const isNew = !before.items.some((i) => i.path === path);
    if (isNew && path.endsWith(".svg")) {
      const { data: file } = await supabase.storage.from(LOGO_BUCKET).download(path);
      const problem = file ? svgProblem(await file.text()) : "We couldn't read one of the SVGs. Please upload it again.";
      if (problem) {
        await supabase.storage.from(LOGO_BUCKET).remove([path]);
        return { error: problem };
      }
    }
    const label =
      typeof raw?.name === "string"
        ? raw.name
            .replace(/[^\p{L}\p{N} ._-]/gu, "")
            .trim()
            .slice(0, 60)
        : "";
    items.push({ path, url: supabase.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl, name: label || "Logo" });
  }
  const ok = (ref: unknown, extra: string[]): ref is string =>
    typeof ref === "string" && (extra.includes(ref) || ref === "detected" || ref === "none" || items.some((i) => i.path === ref));
  if (!ok(sent.light, []) || !ok(sent.dark, ["same"])) return { error: "Choose a logo for light and dark mode." };
  const logos = { items, light: sent.light, dark: sent.dark };

  const { error } = await supabase
    .from("businesses")
    .update({ name, brand_logos: logos as unknown as Json, brand_fonts: fonts as Json, brand_style: style as unknown as Json })
    .eq("id", business.id);
  if (error) return { error: "We couldn't save your brand. Please try again." };
  // Files removed from the library are no longer referenced.
  const removed = before.items.filter((i) => !items.some((n) => n.path === i.path)).map((i) => i.path);
  if (removed.length) await supabase.storage.from(LOGO_BUCKET).remove(removed);
  refresh();
  return { saved: true };
}

/**
 * The chosen fonts, each checked against the Google Fonts catalog (which also
 * supplies the weights to load). If the catalog can't be reached, a
 * well-formed choice is kept as sent. Null when a family isn't on Google Fonts.
 */
async function readFonts(raw: string): Promise<BrandFonts | null> {
  let sent: Record<string, unknown>;
  try {
    sent = JSON.parse(raw);
  } catch {
    return {};
  }
  const out: BrandFonts = {};
  for (const { id } of FONT_ROLES) {
    const font = parseGoogleFont(sent?.[id]);
    if (!font) continue; // not chosen: use the website's font
    const checked = await findGoogleFont(font.family);
    if (!checked && (await googleCatalog())) return null; // catalog is up and doesn't have it
    out[id] = checked ?? font;
  }
  return out;
}
