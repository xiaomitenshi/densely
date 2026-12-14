"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deleteConnection } from "@/lib/channels/connections";
import { ALL_CHANNELS } from "@/lib/channels";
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

/** Removes the signed-in user's connection for one platform, including the stored credential. */
export async function disconnectChannel(formData: FormData) {
  const platform = String(formData.get("platform") ?? "");
  if (!ALL_CHANNELS.some((channel) => channel.id === platform)) redirect("/channels?error=unsupported");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const result = await deleteConnection(userId, platform);
  refresh();
  if ("error" in result) redirect(`/channels?error=${result.error}`);
  redirect("/channels");
}

/** Re-renders the page so live account data (Instagram numbers) is read again. */
export async function refreshChannels() {
  refresh();
}
