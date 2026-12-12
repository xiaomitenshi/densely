/**
 * Onboarding choices. Values must match the check constraints on
 * public.businesses (supabase/migrations/*_create_businesses.sql).
 */

export const CUSTOMER_TYPES = [
  { value: "b2b", label: "Businesses", hint: "B2B" },
  { value: "b2c", label: "Consumers", hint: "B2C" },
  { value: "c2c", label: "Peer to peer", hint: "C2C" },
  { value: "both", label: "Both", hint: "B2B + B2C" },
] as const;

export const REGIONS = [
  { value: "north_america", label: "North America" },
  { value: "europe", label: "Europe" },
  { value: "asia_pacific", label: "Asia-Pacific" },
  { value: "latin_america", label: "Latin America" },
  { value: "middle_east_africa", label: "Middle East & Africa" },
  { value: "global", label: "Global" },
] as const;

export const CUSTOMER_BASES = [
  { value: "starting", label: "Just starting" },
  { value: "under_100", label: "Under 100" },
  { value: "100_1k", label: "100 – 1,000" },
  { value: "1k_10k", label: "1,000 – 10,000" },
  { value: "10k_plus", label: "10,000+" },
] as const;

export const MAX_TOUCHPOINTS = 10;

export const MARKETING_GOALS = [
  { value: "awareness", label: "Brand awareness" },
  { value: "leads", label: "Lead generation" },
  { value: "sales", label: "Sales growth" },
  { value: "retention", label: "Customer retention" },
  { value: "engagement", label: "Engagement" },
  { value: "launch", label: "Product launch" },
] as const;

type Values<T extends readonly { value: string }[]> = T[number]["value"];

export type OnboardingInput = {
  name: string;
  touchpoints: string[];
  customer_type: Values<typeof CUSTOMER_TYPES>;
  ideal_customer: string;
  customer_regions: Values<typeof REGIONS>[];
  customer_base: Values<typeof CUSTOMER_BASES> | null;
  marketing_goals: Values<typeof MARKETING_GOALS>[];
};

export type FieldErrors = Partial<Record<keyof OnboardingInput, string>>;

const inSet = <T extends readonly { value: string }[]>(opts: T, v: unknown): v is Values<T> =>
  typeof v === "string" && opts.some((o) => o.value === v);

/**
 * Normalizes whatever was typed for a touchpoint: a website, a social
 * profile, a bare domain ("acme.com", "instagram.com/acme"). Mirrors
 * parseInput() in supabase/functions/link-preview. Returns the URL to store,
 * or an error message.
 */
export function normalizeLink(raw: string): { url: string } | { error: string } {
  const value = raw.trim();
  if (!value) return { error: "Enter your website or a social profile link." };
  if (value.length > 2048) return { error: "That link is too long." };
  if (/^@[\w.\-]{1,64}$/.test(value)) {
    return { error: `Add the platform, like instagram.com/${value.slice(1)}` };
  }
  try {
    const url = new URL(/^[a-z][a-z0-9+.\-]*:\/\//i.test(value) ? value : `https://${value}`);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname.includes(".") || url.username || url.password) {
      throw new Error("invalid");
    }
    url.hostname = url.hostname.toLowerCase();
    url.hash = "";
    return { url: url.toString().replace(/\/$/, "") };
  } catch {
    return { error: "Enter a valid link, like acme.com or instagram.com/acme." };
  }
}

/** Raw (untrusted) form values, shared by the client steps and the server action. */
export type OnboardingRaw = {
  name?: string;
  touchpoints?: string[];
  customer_type?: string;
  ideal_customer?: string;
  customer_regions?: string[];
  customer_base?: string;
  marketing_goals?: string[];
};

/**
 * Per-row errors for the touchpoint list (index-aligned with the input).
 * Empty rows are ignored unless every row is empty.
 */
export function touchpointErrors(list: string[]): (string | undefined)[] {
  const seen = new Set<string>();
  const out = list.map((raw) => {
    if (!raw.trim()) return undefined;
    const link = normalizeLink(raw);
    if ("error" in link) return link.error;
    if (seen.has(link.url)) return "You've already added this link.";
    seen.add(link.url);
    return undefined;
  });
  if (list.every((r) => !r.trim())) out[0] = "Add your website or a social profile.";
  if (seen.size > MAX_TOUCHPOINTS) out[0] = `Add up to ${MAX_TOUCHPOINTS} touchpoints.`;
  return out;
}

/** Normalized, de-duplicated, non-empty touchpoints. */
export function cleanTouchpoints(list: string[]): string[] {
  const urls = list.map((raw) => normalizeLink(raw)).flatMap((l) => ("url" in l ? [l.url] : []));
  return [...new Set(urls)];
}

export function validateBusiness(raw: OnboardingRaw): FieldErrors {
  const errors: FieldErrors = {};
  const name = raw.name?.trim() ?? "";
  if (!name) errors.name = "Enter your business or personal brand name.";
  else if (name.length > 120) errors.name = "Keep it under 120 characters.";
  const first = touchpointErrors(raw.touchpoints?.length ? raw.touchpoints : [""]).find(Boolean);
  if (first) errors.touchpoints = first;
  return errors;
}

export function validateCustomers(raw: OnboardingRaw): FieldErrors {
  const errors: FieldErrors = {};
  if (!inSet(CUSTOMER_TYPES, raw.customer_type)) errors.customer_type = "Choose who you sell to.";
  const ideal = raw.ideal_customer?.trim() ?? "";
  if (!ideal) errors.ideal_customer = "Add a short summary.";
  else if (ideal.length > 1000) errors.ideal_customer = "Keep it under 1,000 characters.";
  const regions = raw.customer_regions ?? [];
  if (regions.length === 0) errors.customer_regions = "Choose at least one region.";
  else if (!regions.every((r) => inSet(REGIONS, r))) errors.customer_regions = "Choose regions from the list.";
  if (raw.customer_base && !inSet(CUSTOMER_BASES, raw.customer_base)) errors.customer_base = "Choose from the list.";
  if (!(raw.marketing_goals ?? []).every((g) => inSet(MARKETING_GOALS, g))) errors.marketing_goals = "Choose goals from the list.";
  return errors;
}

/** Validates everything; returns clean input or field errors. */
export function parseOnboarding(raw: OnboardingRaw): { data: OnboardingInput } | { errors: FieldErrors } {
  const errors = { ...validateBusiness(raw), ...validateCustomers(raw) };
  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: {
      name: raw.name!.trim(),
      touchpoints: cleanTouchpoints(raw.touchpoints ?? []),
      customer_type: raw.customer_type as OnboardingInput["customer_type"],
      ideal_customer: raw.ideal_customer!.trim(),
      customer_regions: [...new Set(raw.customer_regions)] as OnboardingInput["customer_regions"],
      customer_base: (raw.customer_base || null) as OnboardingInput["customer_base"],
      marketing_goals: [...new Set(raw.marketing_goals ?? [])] as OnboardingInput["marketing_goals"],
    },
  };
}
