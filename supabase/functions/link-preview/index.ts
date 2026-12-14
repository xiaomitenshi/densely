// Supabase Edge Function: link-preview
//
// Takes whatever a user typed for their business link (a website, a social
// profile URL, a bare domain, "instagram.com/acme", "@acme") and returns a
// normalized URL, the detected platform and handle, plus Open Graph / meta
// preview data fetched from the page, plus `signals` (language, countries,
// structured-data types, commerce and audience wording) that the onboarding
// form uses to suggest answers.
//
// Deployed with verify_jwt = true: only signed-in users (supabase-js
// functions.invoke sends the session JWT) can call it.
//
// With { input, brand: true } it instead reads the site's design language
// (colors, fonts, corners, depth, voice) into a brand kit; see brand.ts.
//
// Safety: http(s) only, DNS-resolved private/loopback/link-local addresses are
// refused at every redirect hop, 6s timeout, 512 KB read cap, HTML only.

import { type BrandKit, readBrand } from "./brand.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TIMEOUT_MS = 6000;
const MAX_BYTES = 512 * 1024;
const MAX_CSS_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 5;
const CACHE_TTL_MS = 10 * 60 * 1000;
// Social sites throttle cloud IPs intermittently; retry failed reads sooner.
const FAILED_CACHE_TTL_MS = 60 * 1000;
const USER_AGENT = "Mozilla/5.0 (compatible; ZenselyLinkPreview/1.0; +https://zensely.com)";

type Platform = { id: string; name: string };

type Preview = {
  ok: true;
  url: string; // normalized, what we store
  finalUrl: string; // after redirects
  hostname: string;
  platform: Platform | null;
  handle: string | null;
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
  fetched: boolean; // false if the page couldn't be read (blocked, timeout, not HTML)
  signals: Signals;
};

/** Facts read from the page that hint at who the business sells to. */
type Signals = {
  lang: string | null; // <html lang> or og:locale, e.g. "en-GB"
  countries: string[]; // ISO 3166-1 alpha-2, from ccTLD, locale and JSON-LD
  global: boolean; // page talks about worldwide / international reach
  schemaTypes: string[]; // JSON-LD @type values (Organization, Store, SoftwareApplication…)
  commerce: boolean; // storefront markers (cart, checkout, Shopify, WooCommerce…)
  audience: { b2b: number; b2c: number; c2c: number }; // wording counts
};

const EMPTY_SIGNALS: Signals = { lang: null, countries: [], global: false, schemaTypes: [], commerce: false, audience: { b2b: 0, b2c: 0, c2c: 0 } };

type Failure = { ok: false; error: string; hint?: string };

const cache = new Map<string, { at: number; value: Preview }>();

/* -------------------------------------------------------------------------- */
/* Input parsing                                                              */
/* -------------------------------------------------------------------------- */

const PLATFORMS: { id: string; name: string; hosts: string[] }[] = [
  { id: "instagram", name: "Instagram", hosts: ["instagram.com", "instagr.am"] },
  { id: "x", name: "X", hosts: ["x.com", "twitter.com"] },
  { id: "facebook", name: "Facebook", hosts: ["facebook.com", "fb.com", "fb.me"] },
  { id: "linkedin", name: "LinkedIn", hosts: ["linkedin.com", "lnkd.in"] },
  { id: "tiktok", name: "TikTok", hosts: ["tiktok.com"] },
  { id: "youtube", name: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { id: "threads", name: "Threads", hosts: ["threads.net", "threads.com"] },
  { id: "pinterest", name: "Pinterest", hosts: ["pinterest.com", "pin.it"] },
  { id: "github", name: "GitHub", hosts: ["github.com"] },
  { id: "bluesky", name: "Bluesky", hosts: ["bsky.app"] },
  { id: "snapchat", name: "Snapchat", hosts: ["snapchat.com"] },
  { id: "linktree", name: "Linktree", hosts: ["linktr.ee"] },
];

function detectPlatform(hostname: string): Platform | null {
  const host = hostname.replace(/^(www|m|mobile)\./, "");
  const match = PLATFORMS.find((p) => p.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
  return match ? { id: match.id, name: match.name } : null;
}

/** Pulls a profile handle out of a social URL path, when there is one. */
function extractHandle(platform: Platform | null, url: URL): string | null {
  if (!platform) return null;
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return null;
  const reserved = new Set(["p", "reel", "reels", "stories", "explore", "watch", "status", "share", "hashtag", "search", "home", "i", "intent"]);
  let candidate: string | undefined;
  switch (platform.id) {
    case "linkedin":
      candidate = ["in", "company", "school", "showcase"].includes(parts[0]) ? parts[1] : undefined;
      break;
    case "youtube":
      candidate = parts[0].startsWith("@") ? parts[0] : ["c", "user", "channel"].includes(parts[0]) ? parts[1] : undefined;
      break;
    case "bluesky":
      candidate = parts[0] === "profile" ? parts[1] : undefined;
      break;
    case "snapchat":
      candidate = parts[0] === "add" ? parts[1] : undefined;
      break;
    default:
      candidate = reserved.has(parts[0].toLowerCase()) ? undefined : parts[0];
  }
  if (!candidate) return null;
  return candidate.startsWith("@") ? candidate : `@${candidate}`;
}

function parseInput(raw: string): { url: URL } | Failure {
  const value = raw.trim();
  if (!value) return { ok: false, error: "Enter a link." };
  if (value.length > 2048) return { ok: false, error: "That link is too long." };

  // A bare handle doesn't say which network it's on.
  if (/^@[\w.\-]{1,64}$/.test(value)) {
    return {
      ok: false,
      error: "Which platform is that handle on?",
      hint: `Try a full link, like instagram.com/${value.slice(1)}`,
    };
  }

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.\-]*:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return { ok: false, error: "That doesn't look like a link.", hint: "Try something like acme.com or instagram.com/acme" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "Only web links (http or https) are supported." };
  }
  if (!url.hostname.includes(".") || url.username || url.password) {
    return { ok: false, error: "That doesn't look like a link.", hint: "Try something like acme.com or instagram.com/acme" };
  }
  url.hostname = url.hostname.toLowerCase();
  url.hash = "";
  return { url };
}

function normalize(url: URL): string {
  return url.toString().replace(/\/$/, "");
}

/* -------------------------------------------------------------------------- */
/* SSRF guard                                                                 */
/* -------------------------------------------------------------------------- */

function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === "::" || v === "::1") return true;
  if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb")) return true;
  const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? isPrivateIPv4(mapped[1]) : false;
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new Error("blocked host");
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    if (isPrivateIPv4(host)) throw new Error("blocked address");
    return;
  }
  if (host.includes(":")) {
    if (isPrivateIPv6(host)) throw new Error("blocked address");
    return;
  }
  const [v4, v6] = await Promise.all([
    Deno.resolveDns(host, "A").catch(() => [] as string[]),
    Deno.resolveDns(host, "AAAA").catch(() => [] as string[]),
  ]);
  if (v4.length === 0 && v6.length === 0) throw new Error("unresolvable host");
  if (v4.some(isPrivateIPv4) || v6.some(isPrivateIPv6)) throw new Error("blocked address");
}

/* -------------------------------------------------------------------------- */
/* Fetch + parse                                                              */
/* -------------------------------------------------------------------------- */

async function fetchHtml(start: URL): Promise<{ html: string; finalUrl: URL } | null> {
  const res = await fetchText(start, "html");
  return res ? { html: res.text, finalUrl: res.finalUrl } : null;
}

/** Stylesheets for the brand kit (same SSRF guard, larger cap). */
async function fetchCss(url: URL): Promise<string | null> {
  return (await fetchText(url, "css"))?.text ?? null;
}

async function fetchText(start: URL, kind: "html" | "css"): Promise<{ text: string; finalUrl: URL } | null> {
  let url = start;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const maxBytes = kind === "css" ? MAX_CSS_BYTES : MAX_BYTES;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url.hostname);
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: kind === "css" ? "text/css,*/*;q=0.1" : "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en",
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) return null;
      const next = new URL(location, url);
      if (next.protocol !== "http:" && next.protocol !== "https:") return null;
      url = next;
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    const typeOk = kind === "css" ? !/html|image|video|audio|font/i.test(type) : /text\/html|application\/xhtml/i.test(type);
    if (!res.ok || !typeOk || !res.body) {
      await res.body?.cancel();
      return null;
    }
    // Read at most maxBytes; for previews the <head> is all we need.
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c.subarray(0, Math.min(c.byteLength, size - offset)), offset);
      offset += c.byteLength;
    }
    return { text: new TextDecoder("utf-8", { fatal: false }).decode(bytes), finalUrl: url };
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:_\-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? "");
  }
  return out;
}

function clean(s: string | undefined | null, max: number): string | null {
  if (!s) return null;
  const v = s.replace(/\s+/g, " ").trim();
  if (!v) return null;
  return v.length > max ? `${v.slice(0, max - 1)}…` : v;
}

function absolute(href: string | undefined, base: URL): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function parseHead(html: string, base: URL) {
  const head = html.slice(0, html.search(/<\/head>/i) > 0 ? html.search(/<\/head>/i) : html.length);
  const meta: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    if (key && a.content && !(key in meta)) meta[key] = a.content;
  }
  let favicon: string | null = null;
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const rel = (a.rel ?? "").toLowerCase();
    if (/(^|\s)(icon|shortcut icon|apple-touch-icon)(\s|$)/.test(rel) && a.href) {
      favicon = absolute(a.href, base);
      if (rel.includes("apple-touch-icon")) break; // prefer the larger icon
    }
  }
  const titleTag = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return {
    title: clean(meta["og:title"] ?? meta["twitter:title"] ?? (titleTag ? decodeEntities(titleTag) : undefined), 140),
    description: clean(meta["og:description"] ?? meta["twitter:description"] ?? meta["description"], 280),
    image: absolute(meta["og:image:secure_url"] ?? meta["og:image"] ?? meta["twitter:image"] ?? meta["twitter:image:src"], base),
    siteName: clean(meta["og:site_name"] ?? meta["application-name"], 80),
    favicon: favicon ?? absolute("/favicon.ico", base),
    meta,
  };
}

/* -------------------------------------------------------------------------- */
/* Signals                                                                    */
/* -------------------------------------------------------------------------- */

// Country-code TLDs (and common second-level forms like .co.uk) → ISO code.
const CC_TLDS = new Set([
  "uk", "de", "fr", "es", "it", "nl", "be", "ch", "at", "se", "no", "dk", "fi", "ie", "pt", "pl", "cz", "gr", "ro", "hu",
  "us", "ca", "mx", "br", "ar", "cl", "co", "pe", "uy",
  "jp", "kr", "cn", "tw", "hk", "sg", "in", "id", "my", "th", "vn", "ph", "au", "nz",
  "ae", "sa", "il", "tr", "eg", "za", "ng", "ke", "ma",
]);
// Generic-use ccTLDs that say nothing about location.
const GENERIC_CC = new Set(["co", "io", "ai", "me", "tv", "fm", "ly", "gg", "so", "to", "app", "dev"]);

function countryFromHost(hostname: string): string | null {
  const parts = hostname.split(".");
  const tld = parts.at(-1) ?? "";
  if (!CC_TLDS.has(tld) || (GENERIC_CC.has(tld) && parts.length < 3)) return null;
  return (tld === "uk" ? "GB" : tld).toUpperCase();
}

function countryFromLocale(locale: string | null): string | null {
  const m = locale?.match(/^[a-z]{2,3}[-_]([a-z]{2})$/i);
  return m ? m[1].toUpperCase() : null;
}

const COUNTRY_NAMES: Record<string, string> = {
  "united states": "US", usa: "US", "united kingdom": "GB", uk: "GB", england: "GB", canada: "CA", mexico: "MX",
  brazil: "BR", argentina: "AR", germany: "DE", france: "FR", spain: "ES", italy: "IT", netherlands: "NL",
  ireland: "IE", sweden: "SE", japan: "JP", "south korea": "KR", korea: "KR", china: "CN", india: "IN",
  singapore: "SG", australia: "AU", "new zealand": "NZ", "united arab emirates": "AE", "saudi arabia": "SA",
  "south africa": "ZA", nigeria: "NG", kenya: "KE", egypt: "EG", israel: "IL", turkey: "TR",
};

function toCountry(v: unknown): string | null {
  if (typeof v === "string") {
    const t = v.trim();
    if (/^[A-Z]{2}$/.test(t)) return t === "UK" ? "GB" : t;
    return COUNTRY_NAMES[t.toLowerCase()] ?? null;
  }
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return toCountry(o.addressCountry ?? o.name ?? o["@id"]);
  }
  return null;
}

/** Walks JSON-LD blocks for @type, address country and areaServed. */
function readJsonLd(html: string) {
  const types = new Set<string>();
  const countries = new Set<string>();
  let worldwide = false;
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((n) => visit(n, depth + 1));
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    (Array.isArray(t) ? t : [t]).forEach((x) => typeof x === "string" && types.add(x));
    const addr = o.address as Record<string, unknown> | undefined;
    const fromAddr = toCountry(addr?.addressCountry ?? null);
    if (fromAddr) countries.add(fromAddr);
    for (const area of [o.areaServed, o.eligibleRegion].flat()) {
      if (typeof area === "string" && /world|global|international/i.test(area)) worldwide = true;
      const c = toCountry(area);
      if (c) countries.add(c);
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") visit(v, depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1].trim()), 0);
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return { types: [...types].slice(0, 12), countries: [...countries], worldwide };
}

function count(text: string, patterns: RegExp[]): number {
  return patterns.reduce((n, p) => n + (text.match(p)?.length ?? 0), 0);
}

const B2B_WORDS = [/\bb2b\b/g, /\bfor (?:teams|businesses|companies|enterprises?|agencies|startups)\b/g, /\benterprise\b/g, /\bsaas\b/g, /\bbook a demo\b|\brequest a demo\b|\bcontact sales\b/g, /\bapi\b/g, /\bworkflow/g, /\bclients?\b/g];
const B2C_WORDS = [/\bb2c\b/g, /\badd to (?:cart|bag|basket)\b/g, /\bshop (?:now|all)\b/g, /\bfree shipping\b/g, /\bcheckout\b/g, /\bour (?:products|collection)\b/g, /\bfor (?:you|your family|kids|women|men)\b/g, /\bsubscribe & save\b/g];
const C2C_WORDS = [/\bc2c\b/g, /\bmarketplace\b/g, /\bsell your\b/g, /\bbuy and sell\b|\bbuy & sell\b/g, /\bsellers?\b/g, /\bpeer[- ]to[- ]peer\b/g, /\bcreators?\b/g, /\blistings?\b/g];

function extractSignals(html: string, url: URL, headMeta: Record<string, string>): Signals {
  const lang = html.match(/<html[^>]*\blang=["']?([\w-]+)/i)?.[1] ?? headMeta["og:locale"] ?? null;
  const ld = readJsonLd(html);
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).toLowerCase().replace(/\s+/g, " ").slice(0, 60000);
  const countries = new Set<string>(ld.countries);
  const fromHost = countryFromHost(url.hostname);
  if (fromHost) countries.add(fromHost);
  const fromLocale = countryFromLocale(headMeta["og:locale"] ?? null) ?? countryFromLocale(lang);
  if (fromLocale && fromLocale !== "US") countries.add(fromLocale); // en-US is often just a default
  return {
    lang,
    countries: [...countries].slice(0, 8),
    global: ld.worldwide || /\b(worldwide|ships? (?:globally|internationally|worldwide)|international shipping|in \d{2,3}\+? countries|global (?:customers|brands|teams))\b/.test(text),
    schemaTypes: ld.types,
    commerce: /cdn\.shopify\.com|woocommerce|bigcommerce|squarespace-commerce|"@type"\s*:\s*"(?:Product|Offer|Store)"/i.test(html) || /\badd to (?:cart|bag|basket)\b/.test(text),
    audience: { b2b: count(text, B2B_WORDS), b2c: count(text, B2C_WORDS), c2c: count(text, C2C_WORDS) },
  };
}

function bioSignals(bio: string): Pick<Signals, "audience" | "global"> {
  const text = bio.toLowerCase();
  return {
    global: /\b(worldwide|global|international)\b/.test(text),
    audience: { b2b: count(text, B2B_WORDS), b2c: count(text, B2C_WORDS), c2c: count(text, C2C_WORDS) },
  };
}

function isLoginWall(title: string | null, platform: Platform): boolean {
  if (!title) return true;
  const t = title.toLowerCase().trim();
  const name = platform.name.toLowerCase();
  return /\b(log ?in|sign ?in|sign ?up)\b/.test(t) || t === name || t === `${name}.com`;
}

async function preview(url: URL): Promise<Preview> {
  const key = normalize(url);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.value.fetched ? CACHE_TTL_MS : FAILED_CACHE_TTL_MS)) return hit.value;

  const platform = detectPlatform(url.hostname);
  const base: Preview = {
    ok: true,
    url: key,
    finalUrl: key,
    hostname: url.hostname.replace(/^www\./, ""),
    platform,
    handle: extractHandle(platform, url),
    title: null,
    description: null,
    image: null,
    siteName: platform?.name ?? null,
    favicon: null,
    fetched: false,
    signals: { ...EMPTY_SIGNALS, countries: countryFromHost(url.hostname) ? [countryFromHost(url.hostname)!] : [] },
  };

  let result = base;
  try {
    const page = await fetchHtml(url);
    const head = page ? parseHead(page.html, page.finalUrl) : null;
    // Social sites often serve a login wall instead of the profile; its
    // title/description describe the site, not the business, so drop them.
    if (page && head && !(platform && isLoginWall(head.title, platform))) {
      result = {
        ...base,
        finalUrl: normalize(page.finalUrl),
        title: head.title,
        description: head.description,
        image: head.image,
        siteName: head.siteName ?? base.siteName,
        favicon: head.favicon,
        fetched: true,
        // On social sites the page is the platform's; only the profile bio
        // (title/description) speaks for the business.
        signals: platform
          ? { ...EMPTY_SIGNALS, ...bioSignals(`${head.title ?? ""} ${head.description ?? ""}`) }
          : extractSignals(page.html, page.finalUrl, head.meta),
      };
    }
  } catch {
    // Unreachable, blocked by the site, timed out, or refused by the SSRF
    // guard: fall back to what we could tell from the URL alone.
  }

  cache.set(key, { at: Date.now(), value: result });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return result;
}

/* -------------------------------------------------------------------------- */
/* Handler                                                                    */
/* -------------------------------------------------------------------------- */

const brandCache = new Map<string, { at: number; value: BrandKit }>();

async function brandKit(url: URL): Promise<{ ok: true; kit: BrandKit } | Failure> {
  if (detectPlatform(url.hostname)) {
    return { ok: false, error: "Brand kits are read from a website, not a social profile." };
  }
  const key = normalize(url);
  const hit = brandCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { ok: true, kit: hit.value };
  let page: { html: string; finalUrl: URL } | null = null;
  try {
    page = await fetchHtml(url);
  } catch {
    // fall through
  }
  if (!page) return { ok: false, error: "We couldn't read that website.", hint: "It may block automated visits or be offline." };
  const head = parseHead(page.html, page.finalUrl);
  const kit = await readBrand(page.html, page.finalUrl, head, (u) => fetchCss(u), decodeEntities, attrs);
  brandCache.set(key, { at: Date.now(), value: kit });
  if (brandCache.size > 100) brandCache.delete(brandCache.keys().next().value!);
  return { ok: true, kit };
}

function json(body: Preview | Failure | { ok: true; kit: BrandKit }, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);

  let input: unknown;
  let brand: unknown;
  try {
    ({ input, brand } = await req.json());
  } catch {
    return json({ ok: false, error: "Send JSON like { \"input\": \"acme.com\" }." }, 400);
  }
  if (typeof input !== "string") return json({ ok: false, error: "Send JSON like { \"input\": \"acme.com\" }." }, 400);

  const parsed = parseInput(input);
  // Invalid input is a normal outcome for a live preview, so answer 200.
  if ("ok" in parsed) return json(parsed);

  if (brand === true) return json(await brandKit(parsed.url));
  return json(await preview(parsed.url));
});
