import type { GoogleFont } from "@/lib/fonts";
import type { ColorOverrides } from "@/lib/palette";

/**
 * How the brand is set (businesses.brand_style), edited on /brand: the logo
 * lockup (logo size, gap, name size, side by side or stacked) and the weight,
 * italic, case and spacing of each font role. Values are clamped on read
 * because they end up in CSS.
 */
export type TextCase = "none" | "upper" | "lower";
export type TypeStyle = { weight: number; italic: boolean; case: TextCase; tracking: number };
export type Lockup = { layout: "row" | "stack"; logoHeight: number; gap: number; nameSize: number };
export type ModeColors = { bg: string | null; text: string | null };
export type BrandStyle = {
  lockup: Lockup;
  type: { name: TypeStyle; headings: TypeStyle; body: TypeStyle };
  /** Background/text overrides per mode; null = derived from the brand kit (lib/palette.ts). */
  colors: { light: ModeColors; dark: ModeColors } & ColorOverrides;
};

export const LIMITS = {
  logoHeight: [16, 96],
  gap: [0, 64],
  nameSize: [12, 72],
  tracking: [-0.05, 0.3],
} as const;

export const DEFAULT_STYLE: BrandStyle = {
  lockup: { layout: "row", logoHeight: 28, gap: 12, nameSize: 17 },
  type: {
    name: { weight: 600, italic: false, case: "none", tracking: -0.01 },
    headings: { weight: 700, italic: false, case: "none", tracking: -0.02 },
    body: { weight: 400, italic: false, case: "none", tracking: 0 },
  },
  colors: { light: { bg: null, text: null }, dark: { bg: null, text: null } },
};

export const WEIGHTS = [
  { value: 300, label: "Light" },
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 600, label: "Semibold" },
  { value: 700, label: "Bold" },
  { value: 800, label: "Extra bold" },
  { value: 900, label: "Black" },
] as const;

const clamp = (v: unknown, [lo, hi]: readonly [number, number], fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : fallback;
const round = (v: number, step: number) => Math.round(v / step) * step;

function parseType(v: unknown, fallback: TypeStyle): TypeStyle {
  const o = (v && typeof v === "object" ? v : {}) as Partial<TypeStyle>;
  return {
    weight: round(clamp(o.weight, [100, 900], fallback.weight), 100),
    italic: typeof o.italic === "boolean" ? o.italic : fallback.italic,
    case: o.case === "upper" || o.case === "lower" || o.case === "none" ? o.case : fallback.case,
    tracking: Math.round(clamp(o.tracking, LIMITS.tracking, fallback.tracking) * 1000) / 1000,
  };
}

const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
function parseColors(v: unknown): ModeColors {
  const o = (v && typeof v === "object" ? v : {}) as Partial<ModeColors>;
  return { bg: hex(o.bg), text: hex(o.text) };
}

export function parseBrandStyle(value: unknown): BrandStyle {
  const o = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Partial<BrandStyle>;
  const l = (o.lockup && typeof o.lockup === "object" ? o.lockup : {}) as Partial<Lockup>;
  const t = (o.type && typeof o.type === "object" ? o.type : {}) as Partial<BrandStyle["type"]>;
  const d = DEFAULT_STYLE;
  return {
    lockup: {
      layout: l.layout === "stack" ? "stack" : "row",
      logoHeight: Math.round(clamp(l.logoHeight, LIMITS.logoHeight, d.lockup.logoHeight)),
      gap: Math.round(clamp(l.gap, LIMITS.gap, d.lockup.gap)),
      nameSize: Math.round(clamp(l.nameSize, LIMITS.nameSize, d.lockup.nameSize)),
    },
    type: { name: parseType(t.name, d.type.name), headings: parseType(t.headings, d.type.headings), body: parseType(t.body, d.type.body) },
    colors: { light: parseColors(o.colors?.light), dark: parseColors(o.colors?.dark) },
  };
}

/** Weights a font offers (variable range or listed weights); unknown fonts offer all. */
export function weightsFor(font: GoogleFont | null | undefined) {
  const all: number[] = WEIGHTS.map((w) => w.value);
  if (!font) return all;
  const range = font.axis.match(/^wght@(\d+)\.\.(\d+)$/);
  if (range) return all.filter((w) => w >= +range[1] && w <= +range[2]);
  const list = font.axis.match(/^wght@([\d;]+)$/);
  const listed = list ? list[1].split(";").map(Number) : [400];
  // Browsers can fake bold from regular; offer it too.
  return [...new Set([...listed, ...(listed.includes(700) ? [] : [700])])].filter((w) => all.includes(w)).sort((a, b) => a - b);
}

/** CSS declarations for a type style (validated values only). */
export function typeCss(t: TypeStyle) {
  return `font-weight: ${t.weight}; font-style: ${t.italic ? "italic" : "normal"}; letter-spacing: ${t.tracking}em;${
    t.case === "none" ? "" : ` text-transform: ${t.case === "upper" ? "uppercase" : "lowercase"};`
  }`;
}

/** The same as a React style object. */
export function typeStyleObject(t: TypeStyle): React.CSSProperties {
  return {
    fontWeight: t.weight,
    fontStyle: t.italic ? "italic" : "normal",
    letterSpacing: `${t.tracking}em`,
    textTransform: t.case === "upper" ? "uppercase" : t.case === "lower" ? "lowercase" : undefined,
  };
}
