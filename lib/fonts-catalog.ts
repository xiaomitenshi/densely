import type { BrandStyle } from "@/lib/brand-style";
import type { BrandKit } from "@/lib/brand-kit";
import { fontStack, googleFontsHref, parseBrandFonts, type FontCategory, type FontRole, type GoogleFont } from "@/lib/fonts";

/**
 * The Google Fonts catalog (server only). Read from Google's public metadata
 * feed, reduced to what we need and kept in memory for a day; the feed is
 * ~2.7 MB, over the fetch data cache limit, hence the module-level memo.
 */
type Entry = GoogleFont & { popularity: number };

const CATEGORY: Record<string, FontCategory> = {
  "Sans Serif": "sans",
  Serif: "serif",
  Monospace: "mono",
  Display: "display",
  Handwriting: "handwriting",
};
const DAY = 24 * 60 * 60 * 1000;
let memo: { at: number; list: Promise<Map<string, Entry> | null> } | null = null;

type Meta = {
  family: string;
  category: string;
  popularity: number;
  isBrandFont?: boolean;
  fonts: Record<string, unknown>;
  axes: { tag: string; min: number; max: number }[];
};

function axisOf(meta: Meta) {
  const wght = meta.axes.find((a) => a.tag === "wght");
  if (wght) return `wght@${Math.round(wght.min)}..${Math.round(wght.max)}`;
  const weights = Object.keys(meta.fonts).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  const wanted = weights.filter((w) => [400, 500, 600, 700].includes(w));
  const use = wanted.length ? wanted : weights.slice(0, 1);
  return use.length === 1 && use[0] === 400 ? "" : `wght@${use.join(";")}`;
}

async function load(): Promise<Map<string, Entry> | null> {
  try {
    const res = await fetch("https://fonts.google.com/metadata/fonts", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const text = (await res.text()).replace(/^\)\]\}'\s*/, "");
    const list = (JSON.parse(text) as { familyMetadataList: Meta[] }).familyMetadataList;
    const map = new Map<string, Entry>();
    for (const m of list) {
      const category = CATEGORY[m.category];
      if (!category || m.isBrandFont || !/^[A-Za-z0-9 ]{1,60}$/.test(m.family)) continue;
      const ital = Object.keys(m.fonts).some((k) => k.endsWith("i"));
      map.set(m.family.toLowerCase(), { family: m.family, category, axis: axisOf(m), ital, popularity: m.popularity });
    }
    return map;
  } catch {
    return null;
  }
}

export async function googleCatalog() {
  if (!memo || Date.now() - memo.at > DAY) {
    memo = { at: Date.now(), list: load() };
    const list = await memo.list;
    if (!list) memo = null; // try again next time
    return list;
  }
  return memo.list;
}

export async function findGoogleFont(family: string): Promise<GoogleFont | null> {
  const entry = (await googleCatalog())?.get(family.trim().toLowerCase());
  return entry ? { family: entry.family, category: entry.category, axis: entry.axis, ital: entry.ital } : null;
}

/** Families matching the query, best first (prefix matches, then popularity). */
export async function searchGoogleFonts(query: string, limit = 12): Promise<GoogleFont[] | null> {
  const catalog = await googleCatalog();
  if (!catalog) return null;
  const q = query.trim().toLowerCase();
  const all = [...catalog.values()];
  const hits = q ? all.filter((f) => f.family.toLowerCase().includes(q)) : all;
  return hits
    .sort((a, b) => Number(!b.family.toLowerCase().startsWith(q)) - Number(!a.family.toLowerCase().startsWith(q)) || a.popularity - b.popularity)
    .slice(0, limit)
    .map(({ family, category, axis, ital }) => ({ family, category, axis, ital }));
}

export type ResolvedFont = { family: string | null; stack: string; source: "chosen" | "website" | "default"; google: GoogleFont | null };
export type ResolvedFonts = Record<FontRole, ResolvedFont> & { href: string | null };

/**
 * The fonts every generated page uses: the ones chosen on /brand, else the
 * website's (loaded from Google Fonts when it's a Google family), else the
 * system stack. Logo text falls back to the headings font.
 */
export async function resolveBrandFonts(stored: unknown, kit: BrandKit | null, style?: BrandStyle): Promise<ResolvedFonts> {
  const chosen = parseBrandFonts(stored);
  const fromKit = async (role: "headings" | "body"): Promise<ResolvedFont> => {
    const f = kit?.fonts.find((x) => x.role === role) ?? kit?.fonts.find((x) => x.role === "body");
    if (!f || f.category === "system") return { family: null, stack: fontStack(null, "system"), source: "default", google: null };
    const google = await findGoogleFont(f.family);
    const category = google?.category ?? (f.category === "display" ? "display" : f.category);
    return { family: f.family, stack: fontStack(google?.family ?? f.family, category), source: "website", google };
  };
  const pick = (font: GoogleFont | undefined): ResolvedFont | null =>
    font ? { family: font.family, stack: fontStack(font.family, font.category), source: "chosen", google: font } : null;

  const headings = pick(chosen.headings) ?? (await fromKit("headings"));
  const body = pick(chosen.body) ?? (await fromKit("body"));
  const name = pick(chosen.name) ?? { ...headings, source: headings.source };
  const italic = (["name", "headings", "body"] as const).filter((r) => style?.type[r].italic).map((r) => ({ name, headings, body })[r].google?.family ?? "");
  return { name, headings, body, href: googleFontsHref([name.google, headings.google, body.google], italic) };
}
