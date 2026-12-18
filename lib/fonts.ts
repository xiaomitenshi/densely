/**
 * Brand fonts (businesses.brand_fonts), chosen on /brand. Each role is a
 * Google Fonts family; a missing role uses the font read from the website
 * (brand kit). Client-safe: no catalog here (see lib/fonts-catalog.ts).
 */

export const FONT_ROLES = [
  { id: "name", label: "Logo text", hint: "Your brand name next to the logo." },
  { id: "headings", label: "Headings", hint: "Titles and section headings." },
  { id: "body", label: "Body", hint: "Paragraphs and everything else." },
] as const;
export type FontRole = (typeof FONT_ROLES)[number]["id"];

export type FontCategory = "sans" | "serif" | "mono" | "display" | "handwriting";
/** `axis` is the css2 weight spec, e.g. "wght@300..800" or "wght@400;700", or "" (regular only). */
export type GoogleFont = { family: string; category: FontCategory; axis: string; ital?: boolean };
export type BrandFonts = Partial<Record<FontRole, GoogleFont>>;

/** A small starting set; any other Google Font can be searched or pasted. */
export const POPULAR_FONTS: GoogleFont[] = [
  { family: "Inter", category: "sans", axis: "wght@100..900", ital: true },
  { family: "DM Sans", category: "sans", axis: "wght@100..1000", ital: true },
  { family: "Manrope", category: "sans", axis: "wght@200..800" },
  { family: "Space Grotesk", category: "sans", axis: "wght@300..700" },
  { family: "Poppins", category: "sans", axis: "wght@400;500;600;700", ital: true },
  { family: "Playfair Display", category: "serif", axis: "wght@400..900", ital: true },
  { family: "Fraunces", category: "serif", axis: "wght@100..900", ital: true },
  { family: "Lora", category: "serif", axis: "wght@400..700", ital: true },
  { family: "Bebas Neue", category: "display", axis: "" },
  { family: "JetBrains Mono", category: "mono", axis: "wght@100..800", ital: true },
];

const FAMILY = /^[A-Za-z0-9 ]{1,60}$/;
const AXIS = /^(wght@(\d{1,4}\.\.\d{1,4}|\d{1,4}(;\d{1,4}){0,8}))?$/;
const CATEGORIES: FontCategory[] = ["sans", "serif", "mono", "display", "handwriting"];

export function parseGoogleFont(value: unknown): GoogleFont | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<GoogleFont>;
  if (typeof v.family !== "string" || !FAMILY.test(v.family)) return null;
  if (typeof v.axis !== "string" || !AXIS.test(v.axis)) return null;
  if (!CATEGORIES.includes(v.category as FontCategory)) return null;
  return { family: v.family, category: v.category as FontCategory, axis: v.axis, ...(v.ital === true ? { ital: true } : {}) };
}

/** Reads stored JSON defensively: only well-formed roles survive (they end up in CSS and URLs). */
export function parseBrandFonts(value: unknown): BrandFonts {
  const out: BrandFonts = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const { id } of FONT_ROLES) {
    const font = parseGoogleFont((value as Record<string, unknown>)[id]);
    if (font) out[id] = font;
  }
  return out;
}

const GENERIC: Record<FontCategory | "system", string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, Menlo, monospace",
  display: "system-ui, sans-serif",
  handwriting: "cursive",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};

/** A CSS font-family stack; the family is already validated, quotes are added here. */
export function fontStack(family: string | null, category: FontCategory | "system" = "sans") {
  const clean = family?.replace(/["';{}<>\\]/g, "").trim();
  return clean && category !== "system" ? `"${clean}", ${GENERIC[category]}` : GENERIC[category];
}

/** The css2 spec after "family=Name:", with italics when asked for and the font has them. */
function familySpec(f: GoogleFont, italic: boolean) {
  if (!italic || !f.ital) return f.axis;
  const range = f.axis.match(/^wght@(\d+\.\.\d+)$/);
  if (range) return `ital,wght@0,${range[1]};1,${range[1]}`;
  const list = f.axis.match(/^wght@([\d;]+)$/);
  if (list) {
    const w = list[1].split(";");
    return `ital,wght@${[...w.map((x) => `0,${x}`), ...w.map((x) => `1,${x}`)].join(";")}`;
  }
  return "ital@0;1";
}

/**
 * One Google Fonts stylesheet URL for all the families given (deduplicated),
 * or null. `italic` lists families that are also used in italic.
 */
export function googleFontsHref(fonts: (GoogleFont | null | undefined)[], italic: string[] = []) {
  const seen = new Map<string, GoogleFont>();
  for (const f of fonts) if (f && !seen.has(f.family)) seen.set(f.family, f);
  if (seen.size === 0) return null;
  const families = [...seen.values()].map((f) => {
    const spec = familySpec(f, italic.includes(f.family));
    return `family=${f.family.replace(/ /g, "+")}${spec ? `:${spec}` : ""}`;
  });
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

/** "Space Grotesk" from a pasted Google Fonts link (specimen, share or css2 URL), else null. */
export function familyFromGoogleUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)fonts\.(google|googleapis)\.com$/.test(url.hostname)) return null;
  const specimen = url.pathname.match(/^\/specimen\/([^/]+)/);
  const raw = specimen ? specimen[1] : (url.searchParams.get("family") ?? url.searchParams.get("query"));
  if (!raw) return null;
  const family = decodeURIComponent(raw.split(":")[0]).replace(/\+/g, " ").trim();
  return FAMILY.test(family) ? family : null;
}
