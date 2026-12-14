"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { parseOnboarding, type FieldErrors } from "@/lib/onboarding/options";

export type OnboardingState = { error?: string; fieldErrors?: FieldErrors } | undefined;

export async function completeOnboarding(_: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const parsed = parseOnboarding({
    name: String(formData.get("name") ?? ""),
    touchpoints: formData.getAll("touchpoints").map(String),
    customer_type: String(formData.get("customer_type") ?? ""),
    ideal_customer: String(formData.get("ideal_customer") ?? ""),
    customer_regions: formData.getAll("customer_regions").map(String),
    customer_base: String(formData.get("customer_base") ?? ""),
    marketing_goals: formData.getAll("marketing_goals").map(String),
  });
  if ("errors" in parsed) return { error: "Please check the highlighted fields.", fieldErrors: parsed.errors };
  if (!supabasePublicEnv()) return { error: "Supabase is not configured." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again." };

  // owner_id defaults to auth.uid(); RLS only allows inserting your own row.
  const { error } = await supabase.from("businesses").insert(parsed.data);
  // 23505 = unique violation: already onboarded (e.g. a double submit). Treat as done.
  if (error && error.code !== "23505") {
    return { error: "We couldn't save your details. Please try again." };
  }

  refresh();
  return undefined;
}
