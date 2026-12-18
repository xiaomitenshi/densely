/**
 * Color math shared by generated pages and the /brand editor (client-safe),
 * and the light + dark palettes every generated page uses.
 */
import type { BrandKit } from "@/lib/brand-kit";

export const HEX = /^#[0-9a-f]{6}$/i;

export function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

/** Black or white, whichever reads better on `hex`. */
export const inkOn = (hex: string) => (luminance(hex) > 0.4 ? "#111111" : "#ffffff");

export const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

export type Mode = "light" | "dark";
export type Palette = { bg: string; text: string; accent: string };
export type ColorOverrides = Partial<Record<Mode, { bg: string | null; text: string | null }>>;

const pickColor = (kit: BrandKit | null, role: string) => kit?.colors.find((c) => c.role === role && HEX.test(c.hex))?.hex;
export const primaryOf = (kit: BrandKit | null) => pickColor(kit, "primary") ?? "#111111";

/**
 * Light and dark palettes. The site's own background/text fill the mode they
 * belong to; the other mode is derived from the primary color. Overrides from
 * /brand win, but text always keeps 4.5:1 contrast and accents 3:1.
 */
export function brandPalettes(kit: BrandKit | null, overrides: ColorOverrides = {}): Record<Mode, Palette> {
  const primary = primaryOf(kit);
  const siteBg = pickColor(kit, "background") ?? "#ffffff";
  const siteText = pickColor(kit, "text");
  const siteIsDark = luminance(siteBg) < 0.2;
  const derived: Record<Mode, { bg: string; text: string }> = {
    light: { bg: mix("#ffffff", primary, 0.03), text: "#111111" },
    dark: { bg: mix("#0c0c10", primary, 0.08), text: "#f2f2f4" },
  };
  const base: Record<Mode, { bg: string; text: string | undefined }> = {
    light: siteIsDark ? derived.light : { bg: siteBg, text: siteText },
    dark: siteIsDark ? { bg: siteBg, text: siteText } : derived.dark,
  };
  const finish = (mode: Mode): Palette => {
    const o = overrides[mode];
    const bg = o?.bg && HEX.test(o.bg) ? o.bg : base[mode].bg;
    let text = o?.text && HEX.test(o.text) ? o.text : (base[mode].text ?? derived[mode].text);
    if (contrast(text, bg) < 4.5) text = luminance(bg) < 0.2 ? "#f5f5f5" : "#111111";
    // Accents: the primary when it reads; in dark mode try a lighter tint first.
    const tint = mix(primary, "#ffffff", 0.45);
    const accent = contrast(primary, bg) >= 3 ? primary : luminance(bg) < 0.2 && contrast(tint, bg) >= 3 ? tint : text;
    return { bg, text, accent };
  };
  return { light: finish("light"), dark: finish("dark") };
}

/** Which mode the website's own colors fill (the other is derived), or null with no kit. */
export function siteMode(kit: BrandKit | null): Mode | null {
  if (!kit) return null;
  return luminance(pickColor(kit, "background") ?? "#ffffff") < 0.2 ? "dark" : "light";
}
