"use server";

import { refresh } from "next/cache";
import { getBusiness } from "@/lib/business";
import { cleanTouchpoints, MAX_TOUCHPOINTS, normalizeLink } from "@/lib/onboarding/options";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type AddTouchpointState = { error?: string; ok?: boolean } | undefined;

/** Appends a profile link to the business's touchpoints (used after creating an account). */
export async function addTouchpoint(_: AddTouchpointState, formData: FormData): Promise<AddTouchpointState> {
  const link = normalizeLink(String(formData.get("url") ?? ""));
  if ("error" in link) return { error: link.error };
  if (!supabasePublicEnv()) return { error: "Supabase is not configured." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Your session has expired. Please sign in again." };

  const business = await getBusiness();
  if (!business) return { error: "Finish setting up your workspace first." };
  const touchpoints = cleanTouchpoints([...business.touchpoints, link.url]);
  if (touchpoints.length === business.touchpoints.length) return { ok: true }; // already there
  if (touchpoints.length > MAX_TOUCHPOINTS) return { error: `You can have up to ${MAX_TOUCHPOINTS} touchpoints.` };

  // RLS limits updates to the user's own row.
  const { error } = await supabase.from("businesses").update({ touchpoints }).eq("id", business.id);
  if (error) return { error: "We couldn't save that link. Please try again." };

  refresh();
  return { ok: true };
}
