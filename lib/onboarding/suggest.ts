import type { OnboardingInput } from "./options";

/** Page signals returned by the `link-preview` Edge Function (see its `Signals` type). */
export type LinkSignals = {
  lang: string | null;
  countries: string[];
  global: boolean;
  schemaTypes: string[];
  commerce: boolean;
  audience: { b2b: number; b2c: number; c2c: number };
};

export type TouchpointPreview = {
  hostname: string;
  platform: { id: string; name: string } | null;
  description: string | null;
  fetched: boolean;
  signals?: LinkSignals;
};

type Suggestible = Pick<OnboardingInput, "customer_type" | "customer_regions" | "ideal_customer" | "marketing_goals">;

export type Suggestions = {
  values: Partial<Suggestible>;
  /** Hostnames whose pages contributed, for the "pre-filled from" note. */
  sources: string[];
};

const REGION_OF: Record<string, Suggestible["customer_regions"][number]> = {};
const add = (region: Suggestible["customer_regions"][number], codes: string) =>
  codes.split(" ").forEach((c) => (REGION_OF[c] = region));
add("north_america", "US CA");
add("latin_america", "MX BR AR CL CO PE UY");
add("europe", "GB DE FR ES IT NL BE CH AT SE NO DK FI IE PT PL CZ GR RO HU");
add("asia_pacific", "JP KR CN TW HK SG IN ID MY TH VN PH AU NZ");
add("middle_east_africa", "AE SA IL TR EG ZA NG KE MA");

/**
 * Turns what the touchpoints' pages say about themselves into starting
 * answers for the customers step. Conservative: a field is only suggested
 * when the signals clearly point somewhere; the user can change anything.
 */
export function suggestFromTouchpoints(previews: TouchpointPreview[]): Suggestions {
  const read = previews.filter((p) => p.fetched && p.signals);
  const values: Partial<Suggestible> = {};
  if (previews.length === 0) return { values, sources: [] };

  // Who they sell to: wording counts, plus storefront markup leaning B2C.
  let b2b = 0;
  let b2c = 0;
  let c2c = 0;
  for (const { signals: s } of read) {
    b2b += s!.audience.b2b;
    b2c += s!.audience.b2c + (s!.commerce ? 3 : 0) + (s!.schemaTypes.some((t) => /^(Store|OnlineStore|Product)$/.test(t)) ? 2 : 0);
    c2c += s!.audience.c2c;
  }
  const top = Math.max(b2b, b2c);
  if (c2c >= 4 && c2c > top * 1.5) values.customer_type = "c2c";
  else if (top >= 2) {
    const low = Math.min(b2b, b2c);
    values.customer_type = low >= 3 && low / top >= 0.5 ? "both" : b2b > b2c ? "b2b" : "b2c";
  }

  // Where: worldwide wording wins, otherwise the regions of any countries seen.
  if (read.some((p) => p.signals!.global)) values.customer_regions = ["global"];
  else {
    const regions = [...new Set(read.flatMap((p) => p.signals!.countries).map((c) => REGION_OF[c]).filter(Boolean))];
    if (regions.length) values.customer_regions = regions;
  }

  // A first draft of the ideal customer: the website's own description, else a profile bio.
  const described = read.find((p) => !p.platform && p.description) ?? read.find((p) => p.description);
  if (described?.description) values.ideal_customer = described.description.slice(0, 1000);

  // Likely goals follow from the audience; a social-only presence leans awareness.
  const commerce = read.some((p) => p.signals!.commerce);
  const goals: Suggestible["marketing_goals"] =
    values.customer_type === "b2b" ? ["leads", "awareness"]
    : values.customer_type === "b2c" ? (commerce ? ["sales", "retention"] : ["awareness", "engagement"])
    : values.customer_type === "c2c" ? ["engagement", "awareness"]
    : values.customer_type === "both" ? ["leads", "sales"]
    : previews.every((p) => p.platform) ? ["awareness", "engagement"]
    : [];
  if (goals.length) values.marketing_goals = goals;

  const sources = Object.keys(values).length ? [...new Set(read.map((p) => p.hostname))] : [];
  return { values, sources };
}
