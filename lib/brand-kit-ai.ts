import type { BrandKit } from "@/lib/brand-kit";
import { parseBrandFonts, type GoogleFont } from "@/lib/fonts";
import { CUSTOMER_TYPES, MARKETING_GOALS } from "@/lib/onboarding/options";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * Building a brand kit with AI when the website can't be read (or there is
 * none). It uses whatever exists: the logo (looked at as an image; an SVG's
 * own colors are read from its code), fonts chosen on /brand, any partial
 * kit, and the business profile. The result has the same shape as a read kit,
 * marked origin "ai" with the inputs it used in `basis`.
 */

export const TRAIT_LABELS = [
  "Bold", "Colorful", "Company-voiced", "Customer-focused", "Dark", "Detailed", "Direct", "Editorial", "Expressive", "Flat",
  "Friendly", "Gradient-rich", "Layered", "Minimal", "Modern", "Monochrome", "Muted", "Playful", "Precise", "Technical", "Vivid",
] as const;

const hex = { type: "string", pattern: "^#[0-9a-fA-F]{6}$" };
export const BRAND_KIT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["colors", "fonts", "shape", "depth", "theme", "traits"],
  properties: {
    colors: {
      type: "object",
      additionalProperties: false,
      required: ["primary", "secondary", "accent", "background", "text"],
      properties: { primary: hex, secondary: hex, accent: hex, background: hex, text: hex },
    },
    fonts: {
      type: "object",
      additionalProperties: false,
      required: ["headings", "body"],
      properties: {
        headings: { type: "string", description: "A Google Fonts family name." },
        body: { type: "string", description: "A Google Fonts family name." },
      },
    },
    shape: {
      type: "object",
      additionalProperties: false,
      required: ["label", "radius"],
      properties: { label: { type: "string", enum: ["sharp", "subtle", "rounded", "soft"] }, radius: { type: "integer", minimum: 0, maximum: 24 } },
    },
    depth: { type: "string", enum: ["flat", "soft-shadows", "hard-shadows", "gradients"] },
    theme: { type: "string", enum: ["light", "dark"] },
    traits: {
      type: "array",
      minItems: 3,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "evidence"],
        properties: {
          label: { type: "string", enum: [...TRAIT_LABELS] },
          evidence: { type: "string", description: "One short sentence: what in the inputs this comes from." },
        },
      },
    },
  },
} as const;

export type AIKit = {
  colors: Record<"primary" | "secondary" | "accent" | "background" | "text", string>;
  fonts: { headings: string; body: string };
  shape: { label: "sharp" | "subtle" | "rounded" | "soft"; radius: number };
  depth: "flat" | "soft-shadows" | "hard-shadows" | "gradients";
  theme: "light" | "dark";
  traits: { label: string; evidence: string }[];
};

/** Hex colors used in an SVG's code (fills, strokes, stops, styles), most used first. */
export function svgColors(svg: string) {
  const counts = new Map<string, number>();
  for (const m of svg.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    let h = m[1].toLowerCase();
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    counts.set(`#${h}`, (counts.get(`#${h}`) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([h]) => h).slice(0, 8);
}

export type KitInputs = {
  business: Tables<"businesses">;
  previous: BrandKit | null;
  /** Logo URL the model can look at (raster only), and/or colors read from an SVG logo. */
  logoImage: string | null;
  logoSvgColors: string[];
};

/** What the kit will be built from, for the UI and `basis`. */
export function kitBasis({ business, previous, logoImage, logoSvgColors }: KitInputs) {
  const fonts = parseBrandFonts(business.brand_fonts);
  const basis: string[] = [];
  if (logoImage || logoSvgColors.length) basis.push("logo");
  if (Object.keys(fonts).length || previous?.fonts.length) basis.push("fonts");
  if (previous?.colors.length) basis.push("colors");
  basis.push("business profile");
  return basis;
}

export function brandKitPrompt(inputs: KitInputs) {
  const { business, previous, logoImage, logoSvgColors } = inputs;
  const fonts = parseBrandFonts(business.brand_fonts);
  const fontLine = (role: string, f: GoogleFont | undefined, fallback?: string) =>
    f ? `- ${role}: ${f.family} (chosen by the owner; keep it)` : fallback ? `- ${role}: ${fallback} (seen on their site)` : null;
  const sellsTo = CUSTOMER_TYPES.find((t) => t.value === business.customer_type)?.label;
  const goals = MARKETING_GOALS.filter((g) => business.marketing_goals.includes(g.value)).map((g) => g.label);
  const prevFont = (role: "headings" | "body") => previous?.fonts.find((f) => f.role === role)?.family;

  const instructions = [
    "You are a brand designer. Build a coherent brand kit for a small business from the inputs given; some are missing, so infer the rest so it all fits together.",
    "Colors: when a logo is given, the primary, secondary and accent colors must come from it (exact hex values where you can tell). Background and text must give strong contrast (at least 7:1). Avoid pure #000000/#ffffff unless the logo uses them.",
    "Fonts: real Google Fonts family names only. Keep any font the owner chose. Pair headings and body so they suit the logo and the business.",
    "Shape and depth: pick what the logo's geometry suggests (sharp edges → sharp; round marks → rounded or soft).",
    "Traits: 3 to 5 from the allowed list; each evidence sentence names the input it comes from (the logo, a font, the audience...). Never claim to have seen a website.",
  ].join("\n");

  const input = [
    `Business: ${business.name}`,
    `What they do and for whom: ${business.ideal_customer}`,
    sellsTo ? `Sells to: ${sellsTo}` : null,
    goals.length ? `Marketing goals: ${goals.join(", ")}` : null,
    logoImage ? "Logo: attached as an image." : null,
    logoSvgColors.length ? `Colors used in the logo's SVG code, most used first: ${logoSvgColors.join(", ")}` : null,
    !logoImage && !logoSvgColors.length ? "Logo: none available." : null,
    "Fonts:",
    fontLine("Headings", fonts.headings, prevFont("headings")) ?? "- Headings: not chosen",
    fontLine("Body", fonts.body, prevFont("body")) ?? "- Body: not chosen",
    previous?.colors.length ? `Colors already seen on their site: ${previous.colors.map((c) => `${c.hex} (${c.role})`).join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return { instructions, input, images: logoImage ? [logoImage] : [] };
}

/** The AI's answer as a BrandKit; fonts are kept only if they're real Google Fonts. */
export function kitFromAI(
  ai: AIKit,
  { previous, basis, fonts }: { previous: BrandKit | null; basis: string[]; fonts: { headings: GoogleFont | null; body: GoogleFont | null } },
  source: string | null,
): BrandKit {
  const valid = (h: string) => (/^#[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : null);
  const colors = (["primary", "secondary", "accent", "background", "text"] as const)
    .map((role, i) => ({ hex: valid(ai.colors[role]), role, share: [0.4, 0.2, 0.1, 0.2, 0.1][i] }))
    .filter((c): c is BrandKit["colors"][number] => c.hex !== null);
  const fontEntry = (role: "headings" | "body", f: GoogleFont | null) =>
    f ? [{ family: f.family, role, category: f.category === "handwriting" ? ("display" as const) : f.category }] : [];
  return {
    version: 1,
    source: source ?? "",
    analyzedAt: new Date().toISOString(),
    stylesheets: 0,
    theme: ai.theme,
    colors,
    fonts: [...fontEntry("headings", fonts.headings), ...fontEntry("body", fonts.body)],
    shape: { radius: Math.min(Math.max(Math.round(ai.shape.radius), 0), 24), pillShare: 0, label: ai.shape.label },
    depth: { softShadows: ai.depth === "soft-shadows" ? 1 : 0, hardShadows: ai.depth === "hard-shadows" ? 1 : 0, gradients: ai.depth === "gradients" ? 1 : 0 },
    voice: null,
    logo: previous?.logo ?? null, // keeps a logo found on the website; uploads live on businesses
    image: null,
    traits: ai.traits.filter((t) => (TRAIT_LABELS as readonly string[]).includes(t.label)).map((t) => ({ label: t.label, evidence: t.evidence.slice(0, 200) })),
    origin: "ai",
    basis,
  };
}
