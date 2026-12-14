/**
 * Brand kit: the design language read deterministically (no AI) from the
 * business's website by the `link-preview` Edge Function ({ input, brand: true },
 * see supabase/functions/link-preview/brand.ts, which this type mirrors).
 * Stored in businesses.brand_kit.
 */

export type BrandColor = { hex: string; role: "primary" | "secondary" | "accent" | "background" | "text"; share: number };
export type BrandFont = { family: string; role: "headings" | "body" | "code"; category: "serif" | "sans" | "mono" | "display" | "system" };
export type BrandTrait = { label: string; evidence: string };
export type BrandKit = {
  version: 1;
  source: string;
  analyzedAt: string;
  stylesheets: number;
  theme: "light" | "dark" | null;
  colors: BrandColor[];
  fonts: BrandFont[];
  shape: { radius: number | null; pillShare: number; label: "sharp" | "subtle" | "rounded" | "soft" | null };
  depth: { softShadows: number; hardShadows: number; gradients: number };
  voice: { words: number; avgSentence: number; exclaimRate: number; emoji: number; youPer100: number; wePer100: number } | null;
  logo: string | null;
  image: string | null;
  traits: BrandTrait[];
};

const HEX = /^#[0-9a-f]{6}$/;
const httpUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\//.test(v) ? v : null);

/**
 * Reads a stored kit defensively (it's JSON from the database): unknown
 * shapes return null, and values that end up in styles or links are checked.
 */
export function parseBrandKit(value: unknown): BrandKit | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const k = value as Partial<BrandKit>;
  if (k.version !== 1 || !Array.isArray(k.colors) || !Array.isArray(k.fonts) || !Array.isArray(k.traits) || !k.shape || !k.depth) {
    return null;
  }
  return {
    ...(k as BrandKit),
    colors: k.colors.filter((c) => c && HEX.test(c.hex)),
    fonts: k.fonts.filter((f) => f && typeof f.family === "string" && f.family.length <= 60).map((f) => ({ ...f, family: f.family.replace(/["';{}<>]/g, "") })),
    logo: httpUrl(k.logo),
    image: httpUrl(k.image),
    source: httpUrl(k.source) ?? "",
  };
}
