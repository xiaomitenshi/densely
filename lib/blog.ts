import { brandPalettes, contrast, HEX, inkOn, luminance, mix } from "@/lib/palette";
import { DEFAULT_STYLE, typeCss, type BrandStyle } from "@/lib/brand-style";
import type { ResolvedFonts } from "@/lib/fonts-catalog";
import type { BrandKit } from "@/lib/brand-kit";
import { CUSTOMER_TYPES, MARKETING_GOALS, REGIONS } from "@/lib/onboarding/options";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * Blog posts: generated as structured JSON (never raw HTML or markdown), stored
 * in blog_posts.content, and rendered to a standalone page styled with the
 * business's brand kit. All text is escaped when rendered.
 */

export type BlogBlock = { type: "paragraph" | "list" | "quote"; text: string; items: string[] };
export type BlogSection = { heading: string; blocks: BlogBlock[]; illustration: string };
export type BlogContent = {
  title: string;
  description: string;
  hero: string; // illustration brief for the top of the post
  intro: string;
  sections: BlogSection[];
  cta: { heading: string; text: string; label: string };
};

/** Generated illustrations (blog_posts.images); keys of `sections` are section indexes. */
export type BlogImage = { url: string; alt: string; path: string };
export type BlogImages = { hero?: BlogImage; sections?: Record<string, BlogImage>; error?: string };

export function parseBlogImages(value: unknown): BlogImages {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const v = value as Record<string, unknown>;
  const img = (x: unknown): BlogImage | undefined => {
    if (!x || typeof x !== "object") return undefined;
    const o = x as Record<string, unknown>;
    return typeof o.url === "string" && /^https:\/\//.test(o.url) && typeof o.path === "string"
      ? { url: o.url, alt: typeof o.alt === "string" ? o.alt.slice(0, 300) : "", path: o.path }
      : undefined;
  };
  const sections: Record<string, BlogImage> = {};
  if (v.sections && typeof v.sections === "object") {
    for (const [k, x] of Object.entries(v.sections as Record<string, unknown>)) {
      const i = img(x);
      if (i && /^\d+$/.test(k)) sections[k] = i;
    }
  }
  return { hero: img(v.hero), sections, error: typeof v.error === "string" ? v.error.slice(0, 300) : undefined };
}

export const BLOG_LENGTHS = [
  { value: "short", label: "Short · about 600 words", words: 600, sections: "3" },
  { value: "medium", label: "Medium · about 1,000 words", words: 1000, sections: "4 to 5" },
  { value: "long", label: "Long · about 1,600 words", words: 1600, sections: "6 to 7" },
] as const;
export type BlogLength = (typeof BLOG_LENGTHS)[number]["value"];

/**
 * Illustration styles (mirrored by the blog_posts.illustration_style check
 * constraint). `brief` tells the writer what to describe; `art` is the art
 * direction given to the image model for every picture in the post.
 */
export const ILLUSTRATION_STYLES = [
  {
    value: "characters",
    label: "Characters",
    hint: "Friendly cartoon people in scenes",
    people: true,
    brief: "a scene with one to three friendly characters doing something specific (their pose, expression and what they hold), in a simple setting",
    art: "Modern editorial character illustration, like a contemporary tech or lifestyle blog. Friendly, expressive cartoon characters with simplified features, slightly exaggerated proportions and confident poses; a diverse mix of ages, skin tones and body types. Clean vector shapes with subtle texture or grain, limited shading, a simple supporting environment with a few props.",
  },
  {
    value: "characters_3d",
    label: "3D characters",
    hint: "Soft, rounded 3D characters",
    people: true,
    brief: "a scene with one or two characters (pose, expression, props) in a small, tidy setting",
    art: "Soft 3D illustration of stylized, rounded characters, like a polished animated short: smooth matte materials, gentle studio lighting, soft shadows, a shallow tidy set with a few props. Characters are diverse, appealing and expressive, never photoreal.",
  },
  {
    value: "flat",
    label: "Flat scenes",
    hint: "Clean vector scenes and objects",
    people: false,
    brief: "a concrete scene or arrangement of objects that captures the idea (what's in it and how it's arranged)",
    art: "Flat vector editorial illustration: bold simple shapes, clear silhouettes, a strong focal point, generous negative space, minimal detail. Small, simple figures may appear if the brief mentions people.",
  },
  {
    value: "isometric",
    label: "Isometric",
    hint: "Tidy 3D-view diagrams and worlds",
    people: false,
    brief: "a small isometric world or diagram-like scene (the objects, places and tiny figures in it)",
    art: "Isometric illustration with a consistent 30-degree projection: crisp geometry, tidy small objects and tiny figures, clean flat lighting with soft shading on the faces of shapes.",
  },
  {
    value: "hand_drawn",
    label: "Hand-drawn",
    hint: "Ink lines with watercolor",
    people: true,
    brief: "a warm, human scene with people or hands doing something specific",
    art: "Hand-drawn illustration: loose confident ink linework with watercolor washes, visible paper texture, warm and human, slightly imperfect lines.",
  },
  {
    value: "abstract",
    label: "Abstract",
    hint: "Geometric shapes, no figures",
    people: false,
    brief: "an abstract composition: which shapes, how they relate and what the arrangement suggests",
    art: "Abstract geometric composition: overlapping shapes, rhythm and balance, a clear focal area, no figures or objects.",
  },
] as const;
export type IllustrationStyle = (typeof ILLUSTRATION_STYLES)[number]["value"];
export const illustrationStyle = (value: string | null | undefined) =>
  ILLUSTRATION_STYLES.find((s) => s.value === value) ?? ILLUSTRATION_STYLES[0];

/** How many pictures a post gets (the cover counts as one). */
export const ILLUSTRATION_COUNTS = [
  { value: "0", label: "None · brand pattern only" },
  { value: "1", label: "Cover only" },
  { value: "3", label: "Cover + 2 in the post" },
  { value: "5", label: "Cover + 4 in the post" },
  { value: "8", label: "Cover + every section" },
] as const;
export const MAX_ILLUSTRATIONS = 8;

/** JSON Schema for OpenAI structured outputs (strict: every field required, no extras). */
export const BLOG_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "description", "hero", "intro", "sections", "cta"],
  properties: {
    title: { type: "string", description: "Headline, under 90 characters, no clickbait." },
    description: { type: "string", description: "Meta description, under 155 characters." },
    hero: { type: "string", description: "Brief for the cover illustration: the post's main idea as one scene, 1-3 sentences." },
    intro: { type: "string", description: "Opening paragraph that states what the reader will get." },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["heading", "blocks", "illustration"],
        properties: {
          heading: { type: "string" },
          illustration: { type: "string", description: "Brief for an illustration of this section, 1-3 sentences." },
          blocks: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["type", "text", "items"],
              properties: {
                type: { type: "string", enum: ["paragraph", "list", "quote"] },
                text: { type: "string", description: "Paragraph or quote text; for a list, a short lead-in (may be empty)." },
                items: { type: "array", items: { type: "string" }, description: "List items; empty unless type is list." },
              },
            },
          },
        },
      },
    },
    cta: {
      type: "object",
      additionalProperties: false,
      required: ["heading", "text", "label"],
      properties: {
        heading: { type: "string" },
        text: { type: "string" },
        label: { type: "string", description: "Button label, 2 to 4 words." },
      },
    },
  },
} as const;

/* -------------------------------------------------------------------------- */
/* Prompt                                                                     */
/* -------------------------------------------------------------------------- */

/** Writing rules derived from the brand kit's measured voice and traits. */
export function voiceRules(kit: BrandKit | null): string[] {
  if (!kit) return ["Write in a clear, calm, professional voice.", "Address the reader as \"you\".", "No emoji and no exclamation marks."];
  const rules: string[] = [];
  const traits = kit.traits.map((t) => t.label);
  if (traits.length) rules.push(`The brand reads as: ${traits.join(", ")}. Let the writing feel the same.`);
  const v = kit.voice;
  if (v) {
    const target = Math.round(Math.min(Math.max(v.avgSentence, 8), 24));
    rules.push(`Keep sentences around ${target} words on average, like the brand's website.`);
    if (v.youPer100 >= v.wePer100) rules.push('Speak to the reader directly as "you".');
    else rules.push('Write as the company ("we", "our"), while still speaking to the reader.');
    rules.push(v.exclaimRate >= 0.15 ? "Occasional exclamation marks are on-brand." : "Avoid exclamation marks.");
    rules.push(v.emoji >= 3 ? "One or two emoji are fine where natural." : "No emoji.");
  } else {
    rules.push('Address the reader as "you".', "No emoji.");
  }
  if (traits.includes("Editorial")) rules.push("Favor considered, editorial phrasing over hype.");
  if (traits.includes("Technical")) rules.push("Be precise; concrete specifics beat adjectives.");
  if (traits.includes("Playful")) rules.push("A light, warm tone is welcome.");
  if (traits.includes("Minimal") || traits.includes("Direct")) rules.push("Cut filler; every sentence earns its place.");
  return rules;
}

export function blogPrompt({
  business,
  kit,
  topic,
  notes,
  length,
  style = "characters",
}: {
  business: Tables<"businesses">;
  kit: BrandKit | null;
  topic: string;
  notes: string;
  length: BlogLength;
  style?: IllustrationStyle;
}) {
  const art = illustrationStyle(style);
  const size = BLOG_LENGTHS.find((l) => l.value === length) ?? BLOG_LENGTHS[1];
  const sellsTo = CUSTOMER_TYPES.find((t) => t.value === business.customer_type)?.label;
  const regions = business.customer_regions.map((r) => REGIONS.find((x) => x.value === r)?.label).filter(Boolean);
  const goals = MARKETING_GOALS.filter((g) => business.marketing_goals.includes(g.value)).map((g) => g.label);

  const instructions = [
    `You write blog posts for ${business.name}, published on their own website.`,
    "Write original, useful, accurate content. Do not invent statistics, quotes from real people, customer names, prices or product claims that aren't in the brief; speak in general terms instead.",
    "Use plain text only in every field: no markdown, no HTML, no headings inside paragraphs.",
    `Length: about ${size.words} words across ${size.sections} sections. Mix paragraphs with a list or a pull quote where it helps the reader.`,
    "End with a call to action that fits the business's goals.",
    `Illustration briefs (the cover and every section): for each, describe ${art.brief}. Make each one specific to its section, concrete enough to draw, and different from the others. ${
      art.people ? "Describe characters by what they do and feel, not by name or celebrity likeness." : "Keep people out unless the idea needs them."
    } No text, words, screens with text, logos or brand names in any brief.`,
    ...voiceRules(kit),
  ].join("\n");

  const input = [
    `Business: ${business.name}`,
    `What they do and for whom: ${business.ideal_customer}`,
    sellsTo && `Sells to: ${sellsTo}`,
    regions.length > 0 && `Customer regions: ${regions.join(", ")}`,
    goals.length > 0 && `Marketing goals: ${goals.join(", ")}`,
    "",
    `Topic: ${topic}`,
    notes && `Notes from the author: ${notes}`,
  ]
    .filter((l) => l !== false && l !== undefined)
    .join("\n");

  return { instructions, input };
}

/* -------------------------------------------------------------------------- */
/* Illustrations                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Prompt for the image model. Every picture in a post gets the same art
 * direction and palette block, so they read as one set.
 */
export function illustrationPrompt(brief: string, kit: BrandKit | null, style: IllustrationStyle, cover: boolean) {
  const art = illustrationStyle(style);
  const chromatic = (kit?.colors ?? []).filter((c) => c.role === "primary" || c.role === "secondary" || c.role === "accent").map((c) => c.hex);
  const bg = kit?.colors.find((c) => c.role === "background")?.hex;
  const dark = kit?.theme === "dark";
  const traits = (kit?.traits ?? []).map((t) => t.label.toLowerCase()).slice(0, 4);
  const rounded = kit?.shape.label === "soft" || kit?.shape.label === "rounded" || (kit?.shape.pillShare ?? 0) >= 0.25;
  const lines = [
    `Illustration for a blog post${cover ? " (the cover image)" : ""}.`,
    `Scene: ${brief}`,
    "",
    `Art direction: ${art.art}`,
    chromatic.length
      ? `Color: build the palette around the brand colors ${chromatic.join(", ")} (dominant ${chromatic[0]}), plus tints, shades and neutrals that harmonize with them${bg ? `; background close to ${bg}` : ""}.`
      : "Color: a restrained, harmonious palette of two or three main colors plus neutrals.",
    dark ? "Overall the image can sit on a dark page: rich, deep tones." : "",
    traits.length ? `The brand feels ${traits.join(", ")}; the image should too.` : "",
    rounded ? "Shapes lean soft and rounded." : kit?.shape.label === "sharp" ? "Shapes lean crisp and geometric." : "",
    `Composition: landscape, ${cover ? "one strong focal point with room around it, readable at thumbnail size" : "a clear focal point, uncluttered"}; nothing important cut off at the edges.`,
    "Strictly no text, letters, numbers, signs, logos, watermarks or UI with writing. No real or famous people.",
  ];
  return lines.filter((l) => l !== "").join("\n");
}

/**
 * Which pictures to draw: the cover, then `count - 1` sections spread evenly
 * through the post (sections without a brief are skipped).
 */
export function illustrationJobs(content: BlogContent, count: number) {
  const n = Math.max(0, Math.min(count, MAX_ILLUSTRATIONS));
  if (n === 0) return [];
  const jobs: { key: "hero" | number; brief: string }[] = [{ key: "hero", brief: content.hero || content.title }];
  const withBrief = content.sections.map((s, i) => ({ key: i, brief: s.illustration })).filter((j) => j.brief);
  const want = Math.min(n - 1, withBrief.length);
  for (let k = 0; k < want; k++) jobs.push(withBrief[Math.floor(((k + 0.5) * withBrief.length) / want)]);
  return jobs;
}


/**
 * Fallback illustration when no generated image exists: a deterministic
 * composition of squares and circles in the brand's colors, seeded by the title.
 */
export function brandArtSvg(seed: string, kit: BrandKit | null, bg?: string) {
  const t = { ...brandTokens(kit), ...(bg && HEX.test(bg) ? { bg } : {}) };
  const palette = (kit?.colors ?? []).filter((c) => (c.role === "primary" || c.role === "secondary" || c.role === "accent") && HEX.test(c.hex)).map((c) => c.hex);
  // Shapes must stand off the ground: on a dark ground, lift colors that would vanish into it.
  const colors = (palette.length ? palette : [t.primary, mix(t.primary, t.bg, 0.5)]).map((c) =>
    luminance(t.bg) < 0.2 && contrast(c, t.bg) < 2 ? mix(c, "#ffffff", 0.55) : c,
  );
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let x = h >>> 0 || 1;
  const rand = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
  // 8×4 grid of 200×225 cells filling the 1600×900 frame, plus one large
  // focal shape spanning 2×2 cells.
  const cols = 8, rows = 4, cw = 200, ch = 225, pad = 24;
  const size = cw - pad * 2;
  const r = Math.min(t.radius * 3, size / 2);
  const fx = 1 + Math.floor(rand() * (cols - 3)), fy = Math.floor(rand() * (rows - 1));
  const focal = rand() < 0.5
    ? `<circle cx="${(fx + 1) * cw}" cy="${(fy + 1) * ch}" r="${ch - pad}" fill="${colors[0]}"/>`
    : `<rect x="${fx * cw + pad}" y="${fy * ch + pad}" width="${cw * 2 - pad * 2}" height="${ch * 2 - pad * 2}" rx="${r * 1.5}" fill="${colors[0]}"/>`;
  const shapes: string[] = [focal];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (col >= fx && col <= fx + 1 && row >= fy && row <= fy + 1) continue; // under the focal shape
      const roll = rand();
      if (roll < 0.45) continue;
      const fill = colors[Math.floor(rand() * colors.length)];
      const x0 = col * cw + pad, y0 = row * ch + (ch - size) / 2;
      const paint = rand() < 0.3 ? `fill="none" stroke="${fill}" stroke-width="10"` : `fill="${fill}"`;
      if (roll < 0.72) shapes.push(`<rect x="${x0}" y="${y0}" width="${size}" height="${size}" rx="${r}" ${paint}/>`);
      else if (roll < 0.92) shapes.push(`<circle cx="${x0 + size / 2}" cy="${y0 + size / 2}" r="${size / 2}" ${paint}/>`);
      else shapes.push(`<path d="M${x0} ${y0 + size}A${size} ${size} 0 0 1 ${x0 + size} ${y0}V${y0 + size}Z" fill="${fill}"/>`);
    }
  }
  const ground = mix(t.bg, colors[0], 0.1);
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration in the brand's colors" xmlns="http://www.w3.org/2000/svg"><rect width="1600" height="900" fill="${ground}"/>${shapes.join("")}</svg>`;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Validates and trims model output (or stored JSON); null if unusable. */
export function parseBlogContent(value: unknown): BlogContent | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const sections = Array.isArray(v.sections) ? v.sections : [];
  const content: BlogContent = {
    title: str(v.title, 200),
    description: str(v.description, 400),
    hero: str(v.hero, 600),
    intro: str(v.intro, 3000),
    sections: sections.slice(0, 12).flatMap((s) => {
      if (!s || typeof s !== "object") return [];
      const sec = s as Record<string, unknown>;
      const blocks = (Array.isArray(sec.blocks) ? sec.blocks : []).slice(0, 20).flatMap((b): BlogBlock[] => {
        if (!b || typeof b !== "object") return [];
        const blk = b as Record<string, unknown>;
        const type = blk.type === "list" || blk.type === "quote" ? blk.type : "paragraph";
        const items = Array.isArray(blk.items) ? blk.items.map((i) => str(i, 600)).filter(Boolean).slice(0, 12) : [];
        const text = str(blk.text, 3000);
        if (type === "list" ? items.length === 0 : !text) return [];
        return [{ type, text, items: type === "list" ? items : [] }];
      });
      const heading = str(sec.heading, 200);
      return heading && blocks.length ? [{ heading, blocks, illustration: str(sec.illustration, 600) }] : [];
    }),
    cta: {
      heading: str((v.cta as Record<string, unknown> | undefined)?.heading, 200),
      text: str((v.cta as Record<string, unknown> | undefined)?.text, 600),
      label: str((v.cta as Record<string, unknown> | undefined)?.label, 40),
    },
  };
  if (!content.title || content.sections.length === 0) return null;
  return content;
}

export function slugify(title: string) {
  return (
    title
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "post"
  );
}

export function readingMinutes(content: BlogContent) {
  const words = [content.intro, ...content.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap((b) => [b.text, ...b.items])])]
    .join(" ")
    .split(/\s+/).length;
  return Math.max(1, Math.round(words / 230));
}

/* -------------------------------------------------------------------------- */
/* Branded HTML page                                                          */
/* -------------------------------------------------------------------------- */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);


const GENERIC = { serif: "Georgia, 'Times New Roman', serif", sans: "system-ui, -apple-system, 'Segoe UI', sans-serif", mono: "ui-monospace, Menlo, monospace", display: "system-ui, sans-serif", system: "system-ui, -apple-system, 'Segoe UI', sans-serif" } as const;

/** Design tokens for the page: from the brand kit, else neutral defaults. */
export function brandTokens(kit: BrandKit | null, fonts?: ResolvedFonts | null) {
  const pick = (role: string) => kit?.colors.find((c) => c.role === role && HEX.test(c.hex))?.hex;
  const bg = pick("background") ?? "#ffffff";
  let text = pick("text") ?? (luminance(bg) < 0.2 ? "#f5f5f5" : "#111111");
  if (contrast(text, bg) < 4.5) text = luminance(bg) < 0.2 ? "#f5f5f5" : "#111111";
  const primary = pick("primary") ?? "#111111";
  // Links/accents on the page background need contrast; fall back to the text color.
  const accent = contrast(primary, bg) >= 3 ? primary : text;
  const fontStack = (role: "headings" | "body") => {
    const f = kit?.fonts.find((x) => x.role === role) ?? kit?.fonts.find((x) => x.role === "body");
    if (!f) return GENERIC.system;
    const family = f.family.replace(/["';{}<>\\]/g, "");
    return f.category === "system" ? GENERIC.system : `"${family}", ${GENERIC[f.category]}`;
  };
  const radius = kit?.shape.radius == null ? 8 : Math.min(Math.max(kit.shape.radius, 0), 24);
  return {
    bg,
    text,
    primary,
    ink: inkOn(primary),
    accent,
    heading: fonts?.headings.stack ?? fontStack("headings"),
    body: fonts?.body.stack ?? fontStack("body"),
    name: fonts?.name.stack ?? fontStack("headings"),
    fontsHref: fonts?.href ?? null,
    radius,
    pill: (kit?.shape.pillShare ?? 0) >= 0.25,
  };
}

/** A complete, standalone HTML page for the post (no scripts). */
export function renderBlogHtml({
  content,
  businessName,
  logo: logoUrl = null,
  logoDark: logoDarkUrl,
  kit,
  website,
  date,
  images = {},
  fonts = null,
  style = DEFAULT_STYLE,
}: {
  content: BlogContent;
  businessName: string;
  logo?: string | null;
  /** The dark-mode logo: undefined = same as light, null = none. */
  logoDark?: string | null;
  kit: BrandKit | null;
  website: string | null;
  date: Date;
  images?: BlogImages;
  fonts?: ResolvedFonts | null;
  style?: BrandStyle;
}) {
  const figure = (img: BlogImage | undefined, inline: boolean) =>
    img
      ? `<figure class="art${inline ? " inline" : ""}"><img src="${esc(img.url)}" alt="${esc(img.alt)}" loading="${inline ? "lazy" : "eager"}"></figure>`
      : inline
        ? ""
        : pal.dark.bg === pal.light.bg
          ? `<figure class="art">${brandArtSvg(content.title, kit, pal.light.bg)}</figure>`
          : `<figure class="art"><span class="for-light">${brandArtSvg(content.title, kit, pal.light.bg)}</span><span class="for-dark">${brandArtSvg(content.title, kit, pal.dark.bg)}</span></figure>`;
  const t = brandTokens(kit, fonts);
  const lockup = style.lockup;
  const fontsHref = t.fontsHref && t.fontsHref.startsWith("https://fonts.googleapis.com/") ? t.fontsHref : null;
  const when = new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
  const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//.test(u) ? u : null);
  const logo = safeUrl(logoUrl);
  const logoDark = logoDarkUrl === undefined ? logo : safeUrl(logoDarkUrl);
  const pal = brandPalettes(kit, style.colors);
  const logos =
    logo === logoDark
      ? logo
        ? `<img src="${esc(logo)}" alt="">`
        : ""
      : `${logo ? `<img class="for-light" src="${esc(logo)}" alt="">` : ""}${logoDark ? `<img class="for-dark" src="${esc(logoDark)}" alt="">` : ""}`;
  const safeWebsite = website && /^https?:\/\//.test(website) ? website : null;

  const block = (b: BlogBlock) => {
    if (b.type === "list") {
      return `${b.text ? `<p>${esc(b.text)}</p>` : ""}<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
    }
    if (b.type === "quote") return `<blockquote>${esc(b.text)}</blockquote>`;
    return `<p>${esc(b.text)}</p>`;
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(content.title)} · ${esc(businessName)}</title>
<meta name="description" content="${esc(content.description)}">
<meta name="color-scheme" content="light dark">
${fontsHref ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${esc(fontsHref)}">\n` : ""}<style>
  :root { --bg: ${pal.light.bg}; --text: ${pal.light.text}; --primary: ${t.primary}; --ink: ${t.ink}; --accent: ${pal.light.accent}; --radius: ${t.radius}px; }
  @media (prefers-color-scheme: dark) { :root { --bg: ${pal.dark.bg}; --text: ${pal.dark.text}; --accent: ${pal.dark.accent}; } }
  .for-dark { display: none; }
  @media (prefers-color-scheme: dark) { .for-light { display: none; } .for-dark { display: block; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 18px/1.7 ${t.body}; ${typeCss(style.type.body)} -webkit-font-smoothing: antialiased; }
  :root { --line: color-mix(in srgb, var(--text) 14%, var(--bg)); }
  .muted { color: color-mix(in srgb, var(--text) 62%, var(--bg)); }
  header.site { display: flex; align-items: center; gap: 16px; max-width: 1080px; margin: 0 auto; padding: 20px 24px; border-bottom: 1px solid var(--line); }
  header.site .lockup { display: flex; flex-direction: ${lockup.layout === "stack" ? "column" : "row"}; align-items: ${lockup.layout === "stack" ? "flex-start" : "center"}; gap: ${lockup.gap}px; color: inherit; text-decoration: none; }
  header.site img { height: ${lockup.logoHeight}px; width: auto; max-width: ${lockup.logoHeight * 6}px; object-fit: contain; }
  header.site .name { font: ${lockup.nameSize}px/1 ${t.name}; ${typeCss(style.type.name)} }
  header.site nav { margin-left: auto; font-size: 15px; }
  article { max-width: 720px; margin: 0 auto; padding: 56px 24px 32px; }
  .eyebrow { display: inline-block; font-size: 13px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--accent); }
  h1, h2, blockquote { font-family: ${t.heading}; ${typeCss(style.type.headings)} }
  h1 { font-size: clamp(32px, 5vw, 48px); line-height: 1.12; margin: 12px 0 16px; }
  .lede { font-size: 21px; margin: 0 0 12px; }
  .meta { font-size: 15px; margin: 0 0 40px; padding-bottom: 32px; border-bottom: 1px solid var(--line); }
  h2 { font-size: 28px; line-height: 1.25; margin: 48px 0 12px; }
  p { margin: 0 0 20px; }
  ul { margin: 0 0 24px; padding-left: 1.2em; }
  li { margin: 6px 0; }
  li::marker { color: var(--accent); }
  .art { margin: 0 0 40px; }
  .art.inline { margin: 8px 0 28px; }
  .art img, .art svg { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; border-radius: var(--radius); }
  blockquote { margin: 32px 0; padding: 4px 0 4px 20px; border-left: 4px solid var(--primary); font-size: 22px; line-height: 1.5; }
  .cta { margin: 56px 0 24px; padding: 32px; background: var(--primary); color: var(--ink); border-radius: var(--radius); }
  .cta h2 { margin: 0 0 8px; color: inherit; }
  .cta p { margin: 0 0 20px; opacity: 0.9; }
  .cta a { display: inline-block; padding: 12px 22px; background: var(--ink); color: var(--primary); font-weight: 600; text-decoration: none; border-radius: ${t.pill ? "999px" : "var(--radius)"}; }
  footer { max-width: 1080px; margin: 0 auto; padding: 24px; font-size: 14px; border-top: 1px solid var(--line); }
  a { color: var(--accent); }
</style>
</head>
<body>
<header class="site">
  <span class="lockup">${logos}<span class="name">${esc(businessName)}</span></span>
  <nav class="muted">Blog</nav>
</header>
<article>
  <span class="eyebrow">Blog</span>
  <h1>${esc(content.title)}</h1>
  <p class="lede muted">${esc(content.description)}</p>
  <p class="meta muted">${esc(when)} · ${readingMinutes(content)} min read</p>
  ${figure(images.hero, false)}
  <p>${esc(content.intro)}</p>
  ${content.sections.map((s, i) => `<h2>${esc(s.heading)}</h2>${figure(images.sections?.[i], true)}${s.blocks.map(block).join("")}`).join("\n  ")}
  ${
    content.cta.heading
      ? `<section class="cta"><h2>${esc(content.cta.heading)}</h2><p>${esc(content.cta.text)}</p>${
          safeWebsite ? `<a href="${esc(safeWebsite)}" target="_blank" rel="noopener">${esc(content.cta.label || "Learn more")}</a>` : ""
        }</section>`
      : ""
  }
</article>
<footer class="muted">© ${date.getUTCFullYear()} ${esc(businessName)}</footer>
</body>
</html>`;
}
