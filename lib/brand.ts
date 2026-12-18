import { parseBrandKit } from "@/lib/brand-kit";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * The brand identity used on everything Zensely generates (blog pages etc.),
 * managed on /brand. The name is businesses.name. Logos are a small library
 * of uploads (businesses.brand_logos) plus the logo found on the website;
 * light and dark mode each pick one (or none; dark can follow light).
 */
export type LogoItem = { path: string; url: string; name: string };
/** "detected" | "none" | an item's path; dark mode also allows "same". */
export type LogoRef = string;
export type BrandLogos = { items: LogoItem[]; light: LogoRef; dark: LogoRef };
export type BrandIdentity = {
  name: string;
  /** Light-mode logo (also the default everywhere). */
  logo: string | null;
  /** Dark-mode logo: undefined = same as light, null = none. */
  logoDark: string | null | undefined;
  detectedLogo: string | null;
  logos: BrandLogos;
};

export const MAX_LOGOS = 12;
export const LOGO_PATH = /^[0-9a-f-]{36}\/logo-[0-9a-f-]{36}\.(png|jpg|webp|svg)$/;
const httpUrl = (v: string | null | undefined) => (v && /^https?:\/\//.test(v) ? v : null);

export function parseBrandLogos(business: Pick<Tables<"businesses">, "brand_logos">): BrandLogos {
  const raw = business.brand_logos as Partial<BrandLogos> | null;
  let items: LogoItem[] = [];
  let light: LogoRef = "detected";
  let dark: LogoRef = "same";
  if (raw && typeof raw === "object" && Array.isArray(raw.items)) {
    items = raw.items
      .filter((i): i is LogoItem => !!i && typeof i.path === "string" && LOGO_PATH.test(i.path) && !!httpUrl(i.url))
      .map((i) => ({ path: i.path, url: i.url, name: typeof i.name === "string" ? i.name.slice(0, 60) : "Logo" }))
      .slice(0, MAX_LOGOS);
    light = typeof raw.light === "string" ? raw.light : "detected";
    dark = typeof raw.dark === "string" ? raw.dark : "same";
  }
  const valid = (ref: LogoRef, extra: string[]) => extra.includes(ref) || ref === "detected" || ref === "none" || items.some((i) => i.path === ref);
  return { items, light: valid(light, []) ? light : "detected", dark: valid(dark, ["same"]) ? dark : "same" };
}

export function resolveLogo(ref: LogoRef, logos: BrandLogos, detected: string | null): string | null {
  if (ref === "none") return null;
  if (ref === "detected") return detected;
  return logos.items.find((i) => i.path === ref)?.url ?? null;
}

export function brandIdentity(business: Tables<"businesses">): BrandIdentity {
  const detectedLogo = httpUrl(parseBrandKit(business.brand_kit)?.logo);
  const logos = parseBrandLogos(business);
  const logo = resolveLogo(logos.light, logos, detectedLogo);
  const logoDark = logos.dark === "same" ? undefined : resolveLogo(logos.dark, logos, detectedLogo);
  return { name: business.name, logo, logoDark, detectedLogo, logos };
}

export const LOGO_BUCKET = "brand-assets";
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;
export const LOGO_EXT: Record<(typeof LOGO_TYPES)[number], string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

/**
 * Why an SVG logo can't be used, or null if it's fine. SVGs are only shown
 * through <img> (no scripts run there), but the file is also public in
 * Storage, so anything active or external is refused outright: scripts,
 * event handlers, foreign HTML, javascript: links, external references and
 * entity declarations. Internal references (#id) are allowed.
 */
export function svgProblem(text: string): string | null {
  if (!/<svg[\s>]/i.test(text)) return "That file isn't an SVG image.";
  const bad: [RegExp, string][] = [
    [/<script/i, "scripts"],
    [/<foreignObject/i, "embedded HTML"],
    [/<(iframe|embed|object|audio|video|animate|set)\b/i, "embedded content or animation"],
    [/\son[a-z]+\s*=/i, "event handlers"],
    [/javascript:|data:text\/html/i, "script links"],
    [/<!(ENTITY|DOCTYPE)/i, "entity declarations"],
    [/\b(xlink:)?href\s*=\s*["']\s*(?!#)/i, "links to other files"],
    [/url\(\s*["']?\s*(?!#)/i, "links to other files"],
    [/@import/i, "links to other files"],
  ];
  const hit = bad.find(([re]) => re.test(text));
  return hit ? `This SVG contains ${hit[1]}, which isn't allowed. Export it again as a plain SVG.` : null;
}
export const MAX_LOGO_BYTES = 1024 * 1024;
export const MAX_BRAND_NAME = 120;
