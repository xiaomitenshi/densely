"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deleteConnection } from "@/lib/channels/connections";
import { ALL_CHANNELS } from "@/lib/channels";
import { createClient } from "@/lib/supabase/server";

/** Removes the signed-in user's connection for one platform, including the stored credential. */
export async function disconnectChannel(formData: FormData) {
  const platform = String(formData.get("platform") ?? "");
  if (!ALL_CHANNELS.some((channel) => channel.id === platform)) redirect("/app/channels?error=unsupported");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const result = await deleteConnection(userId, platform);
  refresh();
  if ("error" in result) redirect(`/app/channels?error=${result.error}`);
  redirect("/app/channels");
}

/** Re-renders the page so live account data (Instagram numbers) is read again. */
export async function refreshChannels() {
  refresh();
}
