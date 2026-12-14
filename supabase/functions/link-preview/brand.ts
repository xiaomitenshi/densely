// Brand kit: a deterministic read of a website's design language.
//
// No AI. Everything comes from the page's own code, and every conclusion
// carries the evidence it was drawn from:
//   colors  – theme-color, brand-named CSS variables, colors used on buttons and
//             links, background and text colors, weighted by where they're used
//   fonts   – font-family stacks (resolving CSS variables and Next.js font
//             class names), @font-face and Google Fonts links, by role
//   shape   – border-radius values (median corner, pill share)
//   depth   – box-shadows (blurred vs. hard offset) and gradients
//   voice   – sentence length, exclamations, emoji, "you" vs "we" in body copy
// Fixed rules then turn those readings into a few trait labels.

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

export type Fetcher = (url: URL, kind: "css") => Promise<string | null>;

// Code-split sites ship many small stylesheets; the global one is often late.
const MAX_STYLESHEETS = 40;
const MAX_CSS_CHARS = 2_500_000;

/* -------------------------------------------------------------------------- */
/* Colors                                                                     */
/* -------------------------------------------------------------------------- */

type RGB = [number, number, number];

const clamp = (n: number, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, n));
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0")).join("")}`;

function pct(v: string, scale: number) {
  return v.endsWith("%") ? (parseFloat(v) / 100) * scale : parseFloat(v);
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function oklchToRgb(L: number, C: number, H: number): RGB {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055)) as RGB;
}

const COLOR_RE =
  /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?(?:\s*[,/]\s*([\d.]+%?))?\s*\)|oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)|\b(white|black)\b/gi;

/** Opaque colors in a CSS value (translucent overlays are skipped). */
function colorsIn(value: string): RGB[] {
  const out: RGB[] = [];
  for (const m of value.matchAll(COLOR_RE)) {
    let rgb: RGB | null = null;
    let alpha = 1;
    if (m[1]) {
      let h = m[1];
      if (h.length <= 4) h = [...h].map((c) => c + c).join("");
      rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
      if (h.length === 8) alpha = parseInt(h.slice(6, 8), 16) / 255;
    } else if (m[2]) {
      rgb = [pct(m[2], 255), pct(m[3], 255), pct(m[4], 255)];
      if (m[5]) alpha = pct(m[5], 1);
    } else if (m[6]) {
      rgb = hslToRgb(parseFloat(m[6]) % 360, clamp(parseFloat(m[7]) / 100, 0, 1), clamp(parseFloat(m[8]) / 100, 0, 1));
      if (m[9]) alpha = pct(m[9], 1);
    } else if (m[10]) {
      rgb = oklchToRgb(pct(m[10], 1), parseFloat(m[11]), parseFloat(m[12]));
      if (m[13]) alpha = pct(m[13], 1);
    } else if (m[14]) {
      rgb = m[14].toLowerCase() === "white" ? [255, 255, 255] : [0, 0, 0];
    }
    if (rgb && alpha >= 0.6 && rgb.every(Number.isFinite)) out.push(rgb.map((v) => clamp(v)) as RGB);
  }
  return out;
}

function hsl([r, g, b]: RGB) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l, chroma: d * 255 };
}

function luminance([r, g, b]: RGB) {
  const c = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

const distance = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const isNeutral = (c: RGB) => hsl(c).chroma < 28;

/** Weighted color tally that merges near-identical shades. */
class Palette {
  buckets: { rgb: RGB; weight: number }[] = [];
  add(rgb: RGB, weight: number) {
    const near = this.buckets.find((b) => distance(b.rgb, rgb) < 22);
    if (near) {
      near.weight += weight;
    } else {
      this.buckets.push({ rgb, weight });
    }
  }
  sorted() {
    return [...this.buckets].sort((a, b) => b.weight - a.weight);
  }
}

/* -------------------------------------------------------------------------- */
/* CSS reading                                                                */
/* -------------------------------------------------------------------------- */

type Decl = { selector: string; prop: string; value: string };

function readCss(css: string): { decls: Decl[]; keyframes: number } {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const decls: Decl[] = [];
  // Innermost rules only: `[^{}]` skips @media/@supports wrappers but finds
  // the rules inside them.
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().toLowerCase();
    if (/^(from|to|\d+%)/.test(selector)) continue; // keyframe steps
    for (const part of m[2].split(";")) {
      const i = part.indexOf(":");
      if (i < 1) continue;
      const prop = part.slice(0, i).trim();
      const value = part.slice(i + 1).replace(/!important/i, "").trim();
      if (prop && value) decls.push({ selector, prop: prop.startsWith("--") ? prop : prop.toLowerCase(), value });
    }
  }
  return { decls, keyframes: (text.match(/@(?:-webkit-)?keyframes\b/gi) ?? []).length };
}

function makeResolver(decls: Decl[]) {
  const vars = new Map<string, string>();
  // Prefer :root/html definitions (the light, default theme) over overrides.
  for (const d of decls) {
    if (!d.prop.startsWith("--")) continue;
    const rootish = /(^|,)\s*(:root|html|:host|body)\b/.test(d.selector);
    if (!vars.has(d.prop) || (rootish && !vars.get(`${d.prop}::root`))) {
      vars.set(d.prop, d.value);
      if (rootish) vars.set(`${d.prop}::root`, "1");
    }
  }
  const resolve = (value: string, depth = 0): string =>
    depth > 4 || !value.includes("var(")
      ? value
      : resolve(
          value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, name: string, fallback?: string) =>
            vars.get(name) ?? fallback ?? ""),
          depth + 1,
        );
  return { vars, resolve };
}

const VENDOR_VAR = /^--(swiper|splide|slick|glide|flickity|plyr|vjs|video|toastify|toastr|swal|mapbox|leaflet|fc|wp--preset|wp-|tw-|rsbs|rdp|react-|mui-|chakra-|intercom|hs-|onetrust|ot-|cky-|cc-|klaro|osano|stripe|paypal|shopify-|yotpo|okendo|klaviyo|tidio|zd-|drift|crisp)/i;

/* -------------------------------------------------------------------------- */
/* Fonts                                                                      */
/* -------------------------------------------------------------------------- */

const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded", "math", "emoji", "inherit", "initial", "unset", "revert"]);
const SYSTEM = /^(-apple-system|blinkmacsystemfont|segoe ui|helvetica neue|arial|helvetica|roboto|noto sans|ubuntu|cantarell|oxygen|apple color emoji|segoe ui emoji|segoe ui symbol|noto color emoji|liberation sans|sf pro(?: text| display)?|\.sfnstext)$/i;
const KNOWN_SERIF = /georgia|times|garamond|playfair|merriweather|lora|baskerville|cormorant|caslon|bodoni|didot|tiempos|sectra|freight|canela|recoleta|fraunces|crimson|spectral|source serif|pt serif|dm serif|libre caslon|eb garamond|newsreader|instrument serif|editorial|domaine|gt super|lyon|publico|charter|cambria|book antiqua|palatino/i;
const KNOWN_DISPLAY = /display|poster|bebas|anton|oswald|lobster|pacifico|abril|bungee|righteous|black ops|archivo black|alfa slab|monoton|script|hand|brush|marker/i;
const KNOWN_MONO = /mono|code|courier|consolas|menlo|monaco|fira code|jetbrains|ibm plex mono|source code|inconsolata/i;

/** "__Inter_d65c78" / "'Inter Fallback'" / '"Söhne"' → a clean family name or null. */
function cleanFamily(raw: string): string | null {
  let f = raw.trim().replace(/^["']|["']$/g, "").trim();
  if (!f || /fallback/i.test(f)) return null;
  const next = f.match(/^__(.+?)_[0-9a-f]{5,8}$/i); // next/font class names
  if (next) f = next[1].replace(/_/g, " ");
  if (f.length > 60 || /[{}<>;()]/.test(f)) return null; // unresolved var() etc.
  return f;
}

function firstFamily(stack: string): { family: string; generic: string | null } | null {
  const parts = stack.split(",").map((p) => p.trim()).filter(Boolean);
  const generic = parts.map((p) => p.replace(/["']/g, "").toLowerCase()).find((p) => GENERIC.has(p)) ?? null;
  for (const p of parts) {
    const bare = p.replace(/["']/g, "").trim().toLowerCase();
    if (GENERIC.has(bare) || SYSTEM.test(bare)) {
      // A stack that leads with system fonts means "use the device font".
      if (bare === "system-ui" || bare === "-apple-system" || bare === "blinkmacsystemfont" || bare === "ui-sans-serif") {
        return { family: "System UI", generic };
      }
      continue;
    }
    const f = cleanFamily(p);
    if (f) return { family: f, generic };
  }
  return null;
}

function fontCategory(family: string, generic: string | null): BrandFont["category"] {
  if (family === "System UI") return "system";
  if (KNOWN_MONO.test(family) || generic === "monospace" || generic === "ui-monospace") return "mono";
  if (KNOWN_DISPLAY.test(family)) return "display";
  if (KNOWN_SERIF.test(family) || ((generic === "serif" || generic === "ui-serif") && !/sans/i.test(family))) return "serif";
  return "sans";
}

/* -------------------------------------------------------------------------- */
/* Voice                                                                      */
/* -------------------------------------------------------------------------- */

function readVoice(html: string, decode: (s: string) => string): BrandKit["voice"] {
  const body = html.replace(/<(script|style|noscript|svg|template|nav|footer)[\s\S]*?<\/\1>/gi, " ");
  const blocks: string[] = [];
  for (const m of body.matchAll(/<(p|h[1-3]|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (t.split(" ").length >= 3) blocks.push(/[.!?…]$/.test(t) ? t : `${t}.`);
  }
  const text = blocks.join(" ").slice(0, 40000);
  const words = text.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
  if (words.length < 40) return null;
  const sentences = text.split(/(?<=[.!?…])\s+/).filter((s) => /\p{L}/u.test(s));
  const lower = words.map((w) => w.toLowerCase());
  const n = (set: Set<string>) => lower.filter((w) => set.has(w)).length;
  const you = n(new Set(["you", "your", "yours", "you're", "you’re", "you'll", "you’ll", "yourself"]));
  const we = n(new Set(["we", "our", "ours", "us", "we're", "we’re", "we've", "we’ve"]));
  return {
    words: words.length,
    avgSentence: Math.round((words.length / Math.max(1, sentences.length)) * 10) / 10,
    exclaimRate: Math.round(((text.match(/!/g) ?? []).length / Math.max(1, sentences.length)) * 100) / 100,
    emoji: (text.match(/\p{Extended_Pictographic}/gu) ?? []).length,
    youPer100: Math.round((you / words.length) * 1000) / 10,
    wePer100: Math.round((we / words.length) * 1000) / 10,
  };
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

const lengthPx = (v: string): number | null => {
  const m = v.match(/(-?[\d.]+)(px|rem|em|%)?/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n)) return null;
  if (m[2] === "%") return n >= 50 ? Infinity : null;
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
};

export async function readBrand(
  html: string,
  page: URL,
  head: { meta: Record<string, string>; favicon: string | null; image: string | null },
  fetchText: Fetcher,
  decode: (s: string) => string,
  attrs: (tag: string) => Record<string, string>,
): Promise<BrandKit> {
  // 1. Collect CSS: linked stylesheets (first few), <style> blocks, inline styles.
  const hrefs: string[] = [];
  const googleFamilies: string[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const rel = (a.rel ?? "").toLowerCase();
    if (!a.href || !(rel.includes("stylesheet") || (rel.includes("preload") && a.as === "style"))) continue;
    try {
      const u = new URL(a.href, page);
      if (u.hostname === "fonts.googleapis.com") {
        for (const fam of u.searchParams.getAll("family")) {
          for (const f of fam.split("|")) googleFamilies.push(f.split(":")[0].replace(/\+/g, " "));
        }
        continue;
      }
      if ((u.protocol === "https:" || u.protocol === "http:") && !hrefs.includes(u.toString())) hrefs.push(u.toString());
    } catch {
      // bad href
    }
  }
  const linked = await Promise.all(
    hrefs.slice(0, MAX_STYLESHEETS).map((h) => fetchText(new URL(h), "css").catch(() => null)),
  );
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  const styleAttrs = [...html.matchAll(/\sstyle\s*=\s*"([^"]{1,400})"/gi)].map((m) => `[style]{${decode(m[1])}}`);
  const css = [...linked.filter((c): c is string => !!c), ...inline, ...styleAttrs].join("\n").slice(0, MAX_CSS_CHARS);
  const { decls } = readCss(css);
  const { vars, resolve } = makeResolver(decls);

  // 2. Colors, weighted by where they're used.
  const accentish = new Palette(); // chromatic candidates
  const backgrounds = new Palette();
  const texts = new Palette();
  const themeColor = head.meta["theme-color"] ? colorsIn(head.meta["theme-color"])[0] : undefined;
  if (themeColor && !isNeutral(themeColor)) accentish.add(themeColor, 25);
  for (const [name, value] of vars) {
    if (name.endsWith("::root")) continue;
    // Third-party widgets (sliders, players, WordPress presets…) ship their
    // own "theme" variables; those aren't the brand's.
    if (VENDOR_VAR.test(name)) continue;
    if (/(^|-)(primary|brand|accent|main|theme)(-|$)/i.test(name) && !/foreground|text|-fg$/i.test(name)) {
      for (const c of colorsIn(resolve(value))) if (!isNeutral(c)) accentish.add(c, 12);
    }
  }
  const interactive = /\bbtn\b|button|\bcta\b|(^|[\s,>])a([:.\[\s,]|$)|link|primary|brand|accent/;
  for (const d of decls) {
    const p = d.prop;
    if (p.startsWith("--")) continue;
    const isBg = p === "background" || p === "background-color";
    const isText = p === "color";
    // Outlines/carets are mostly browser-default focus rings, not brand color.
    const isLine = /^(border(-(top|right|bottom|left))?(-color)?|fill|stroke|text-decoration-color)$/.test(p);
    if (!isBg && !isText && !isLine) continue;
    const colors = colorsIn(resolve(d.value));
    if (colors.length === 0) continue;
    const boost = interactive.test(d.selector) ? 3 : 1;
    for (const c of colors) {
      if (!isNeutral(c)) accentish.add(c, (isBg ? 2 : isLine ? 0.5 : 1) * boost);
      else if (isBg) backgrounds.add(c, /(^|,)\s*(html|body|:root)\b/.test(d.selector) ? 20 : 1);
      else if (isText) texts.add(c, /(^|,)\s*(html|body|:root)\b/.test(d.selector) ? 20 : 1);
    }
  }

  // The page may declare its scheme: <html data-theme="dark">, class="dark",
  // or <meta name="color-scheme" content="dark">.
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] ?? "";
  const hinted = /data-(?:theme|mode|color-scheme)=["']?dark|class=["'][^"']*\bdark\b/i.test(htmlTag) || /^dark\b/i.test(head.meta["color-scheme"] ?? "")
    ? "dark"
    : null;
  const bgs = backgrounds.sorted();
  const bg = (hinted === "dark" ? bgs.find((b) => luminance(b.rgb) < 0.2) : undefined)?.rgb ?? bgs[0]?.rgb ?? null;
  const theme = bg ? (luminance(bg) < 0.2 ? "dark" : "light") : hinted;
  const text = texts.sorted().find((t) => !bg || Math.abs(luminance(t.rgb) - luminance(bg)) > 0.4)?.rgb ?? null;
  const chroma = accentish.sorted();
  const picked: { rgb: RGB; weight: number }[] = [];
  for (const c of chroma) {
    if (picked.length === 3) break;
    const { h } = hsl(c.rgb);
    if (picked.every((p) => distance(p.rgb, c.rgb) > 60 && Math.min(Math.abs(hsl(p.rgb).h - h), 360 - Math.abs(hsl(p.rgb).h - h)) > 12)) {
      picked.push(c);
    }
  }
  const total = chroma.reduce((n, c) => n + c.weight, 0) || 1;
  const roles: BrandColor["role"][] = ["primary", "secondary", "accent"];
  const colors: BrandColor[] = picked.map((c, i) => ({ hex: hex(c.rgb), role: roles[i], share: Math.round((c.weight / total) * 100) / 100 }));
  if (bg) colors.push({ hex: hex(bg), role: "background", share: 0 });
  if (text) colors.push({ hex: hex(text), role: "text", share: 0 });

  // 3. Fonts by role.
  const tally = new Map<string, { generic: string | null; body: number; headings: number; code: number; any: number }>();
  const bump = (family: string, generic: string | null, role: "body" | "headings" | "code" | "any", w: number) => {
    const t = tally.get(family) ?? { generic, body: 0, headings: 0, code: 0, any: 0 };
    t.generic ??= generic;
    t[role] += w;
    tally.set(family, t);
  };
  for (const d of decls) {
    if (d.prop !== "font-family") continue;
    const first = firstFamily(resolve(d.value));
    if (!first) continue;
    const s = d.selector;
    const role = /\b(code|pre|kbd|samp)\b|mono/.test(s)
      ? "code"
      : /(^|[\s,>])h[1-3]\b|heading|title|display|hero|headline/.test(s)
        ? "headings"
        : /(^|,)\s*(html|body|:root|:host)\b/.test(s)
          ? "body"
          : "any";
    bump(first.family, first.generic, role, role === "any" ? 1 : 5);
  }
  for (const f of googleFamilies) bump(f, null, "any", 3);
  const best = (role: "body" | "headings" | "code") =>
    [...tally.entries()].filter(([, t]) => t[role] > 0).sort((a, b) => b[1][role] - a[1][role])[0];
  const overall = [...tally.entries()].sort((a, b) => b[1].any + b[1].body - (a[1].any + a[1].body))[0];
  const bodyFont = best("body") ?? overall;
  const headingFont = best("headings");
  const codeFont = best("code");
  const fonts: BrandFont[] = [];
  if (headingFont && headingFont[0] !== bodyFont?.[0]) fonts.push({ family: headingFont[0], role: "headings", category: fontCategory(headingFont[0], headingFont[1].generic) });
  if (bodyFont) fonts.push({ family: bodyFont[0], role: "body", category: fontCategory(bodyFont[0], bodyFont[1].generic) });
  if (codeFont && codeFont[0] !== bodyFont?.[0]) fonts.push({ family: codeFont[0], role: "code", category: "mono" });

  // 4. Shape: corner radii.
  const radii: number[] = [];
  let pills = 0;
  for (const d of decls) {
    if (!/^border(-(top|bottom)-(left|right))?-radius$/.test(d.prop)) continue;
    const v = resolve(d.value).replace(/calc\(([^)]*)\)/g, "$1");
    const px = lengthPx(v);
    if (px === null) continue;
    if (px >= 100) pills++;
    else if (px >= 0) radii.push(px);
  }
  radii.sort((a, b) => a - b);
  const radius = radii.length ? Math.round(radii[Math.floor(radii.length / 2)] * 10) / 10 : null;
  const radiusCount = radii.length + pills;
  const pillShare = radiusCount ? Math.round((pills / radiusCount) * 100) / 100 : 0;
  const shapeLabel = radius === null ? null : radius <= 1 ? "sharp" : radius <= 4 ? "subtle" : radius <= 10 ? "rounded" : "soft";

  // 5. Depth: shadows and gradients.
  let softShadows = 0, hardShadows = 0, gradients = 0;
  for (const d of decls) {
    if (/-gradient\(/.test(d.value) && !d.prop.startsWith("--")) gradients++;
    if (d.prop !== "box-shadow" && d.prop !== "--tw-shadow") continue;
    const v = resolve(d.value);
    if (/^(none|0|initial|unset)$/i.test(v.trim())) continue;
    for (const shadow of v.split(/,(?![^(]*\))/)) {
      if (/inset/i.test(shadow)) continue;
      const lens = [...shadow.replace(COLOR_RE, " ").matchAll(/(-?[\d.]+)(px|rem|em)?/g)].map((m) => lengthPx(m[0]) ?? 0);
      if (lens.length < 2 || colorsIn(shadow).length === 0 && /transparent|#0000\b/.test(shadow)) continue;
      const [x, y, blur = 0] = lens;
      if (x === 0 && y === 0 && blur === 0) continue;
      if (blur === 0) hardShadows++;
      else softShadows++;
    }
  }

  // 6. Voice.
  const voice = readVoice(html, decode);

  // 7. Logo: an <img> that calls itself a logo and names the site's brand (so
  // customer logo walls don't count), else the touch icon.
  let logo: string | null = null;
  const brandToken = page.hostname.replace(/^www\./, "").split(".")[0].toLowerCase();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const file = (a.src ?? "").split("?")[0].split("/").pop() ?? "";
    const label = `${a.alt ?? ""} ${a.class ?? ""} ${a.id ?? ""} ${file}`.toLowerCase();
    if (a.src && /logo/.test(label) && brandToken.length >= 3 && label.includes(brandToken) && !/logo-?(wall|cloud|grid|strip)|customer|partner|client/.test(label)) {
      try {
        const u = new URL(a.src, page);
        if (u.protocol === "https:" || u.protocol === "http:") logo = u.toString();
      } catch {
        // ignore
      }
      if (logo) break;
    }
  }

  // 8. Traits, by fixed rules, each with its evidence.
  const traits: BrandTrait[] = [];
  const primary = picked[0];
  if (!primary) {
    traits.push({ label: "Monochrome", evidence: "No brand color beyond black, white and greys." });
  } else {
    const { s, l } = hsl(primary.rgb);
    if (s >= 0.65 && l >= 0.3 && l <= 0.7) traits.push({ label: "Vivid", evidence: `Primary ${hex(primary.rgb)} is highly saturated.` });
    else if (s < 0.35) traits.push({ label: "Muted", evidence: `Primary ${hex(primary.rgb)} is low in saturation.` });
    const hues = picked.map((p) => hsl(p.rgb).h);
    const spread = hues.length > 2 ? Math.max(...hues) - Math.min(...hues) : 0;
    if (picked.length >= 3 && spread > 90 && picked.every((p) => p.weight / total >= 0.08)) traits.push({ label: "Colorful", evidence: `${picked.length} distinct brand hues.` });
  }
  if (theme === "dark" && bg) traits.push({ label: "Dark", evidence: `Pages sit on a dark ${hex(bg)} background.` });
  if (picked.length <= 1 && softShadows + hardShadows + gradients < 6 && (shapeLabel === "sharp" || shapeLabel === "subtle")) {
    traits.push({ label: "Minimal", evidence: "Few colors, flat surfaces and tight corners." });
  }
  const display = fonts.find((f) => f.role === "headings") ?? fonts.find((f) => f.role === "body");
  if (display) {
    const name = display.family;
    if (display.category === "serif") traits.push({ label: "Editorial", evidence: `${display.role === "headings" ? "Headings" : "Text"} set in ${name}, a serif.` });
    else if (display.category === "mono") traits.push({ label: "Technical", evidence: `Set in ${name}, a monospace font.` });
    else if (display.category === "display") traits.push({ label: "Expressive", evidence: `Headings set in ${name}, a display face.` });
    else if (display.category === "system") traits.push({ label: "Native", evidence: "Uses the device's system font." });
    else traits.push({ label: "Modern", evidence: `Set in ${name}, a sans-serif.` });
  }
  if (shapeLabel === "sharp") traits.push({ label: "Precise", evidence: `Square corners (median radius ${radius}px).` });
  else if (pillShare >= 0.25) traits.push({ label: "Friendly", evidence: `${Math.round(pillShare * 100)}% of rounded elements are pill-shaped.` });
  else if (shapeLabel === "soft") traits.push({ label: "Friendly", evidence: `Soft corners (median radius ${radius}px).` });
  if (hardShadows > softShadows && hardShadows >= 3) traits.push({ label: "Bold", evidence: `${hardShadows} hard, unblurred shadows.` });
  // Counts are of style rules (frameworks ship many), so the bars are high.
  else if (softShadows >= 40) traits.push({ label: "Layered", evidence: `${softShadows} soft shadows give surfaces depth.` });
  else if (softShadows + hardShadows === 0 && gradients === 0 && decls.length > 50) traits.push({ label: "Flat", evidence: "No shadows or gradients." });
  if (gradients >= 60) traits.push({ label: "Gradient-rich", evidence: `${gradients} gradients in the styles.` });
  if (voice) {
    if (voice.avgSentence <= 12) traits.push({ label: "Direct", evidence: `Short sentences, ${voice.avgSentence} words on average.` });
    else if (voice.avgSentence >= 22) traits.push({ label: "Detailed", evidence: `Long sentences, ${voice.avgSentence} words on average.` });
    if (voice.exclaimRate >= 0.15 || voice.emoji >= 3) {
      traits.push({ label: "Playful", evidence: voice.emoji >= 3 ? `${voice.emoji} emoji in the copy.` : "Frequent exclamation marks." });
    }
    if (voice.youPer100 >= 1 && voice.youPer100 >= voice.wePer100 * 1.5) {
      traits.push({ label: "Customer-focused", evidence: `Says "you" ${voice.youPer100} times per 100 words, "we" ${voice.wePer100}.` });
    } else if (voice.wePer100 >= 1 && voice.wePer100 >= voice.youPer100 * 1.5) {
      traits.push({ label: "Company-voiced", evidence: `Says "we" ${voice.wePer100} times per 100 words, "you" ${voice.youPer100}.` });
    }
  }

  return {
    version: 1,
    source: page.toString().replace(/\/$/, ""),
    analyzedAt: new Date().toISOString(),
    stylesheets: linked.filter(Boolean).length,
    theme,
    colors,
    fonts,
    shape: { radius, pillShare, label: shapeLabel },
    depth: { softShadows, hardShadows, gradients },
    voice,
    logo: logo ?? head.favicon,
    image: head.image,
    traits: traits.slice(0, 8),
  };
}
