"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { canResetOrganization } from "@/lib/dev-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ResetState = { error?: string } | undefined;

/** Every file under a folder (one level of subfolders, as both buckets use). */
async function filesUnder(admin: NonNullable<ReturnType<typeof createAdminClient>>, bucket: string, folder: string) {
  const paths: string[] = [];
  const { data: top } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
  for (const entry of top ?? []) {
    if (entry.id) paths.push(`${folder}/${entry.name}`);
    else {
      const { data: inner } = await admin.storage.from(bucket).list(`${folder}/${entry.name}`, { limit: 1000 });
      for (const f of inner ?? []) if (f.id) paths.push(`${folder}/${entry.name}/${f.name}`);
    }
  }
  return paths;
}

/**
 * Prototype tool: deletes the signed-in user's organization (the businesses
 * row and its logo files) so onboarding runs again. Optionally also deletes
 * blog posts with their images and disconnects every channel. Only for the
 * emails in ORG_RESET_EMAILS, checked here on the server.
 */
export async function resetOrganization(_: ResetState, formData: FormData): Promise<ResetState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const email = data?.claims?.email as string | undefined;
  if (!userId) redirect("/login");
  if (!canResetOrganization(email)) return { error: "This account can't reset the organization." };
  if (formData.get("confirm") !== "reset") return { error: "Confirm the reset first." };

  const admin = createAdminClient();
  if (!admin) return { error: "The server key isn't configured (SUPABASE_SECRET_KEY)." };
  const everything = formData.get("everything") === "on";

  const logoFiles = await filesUnder(admin, "brand-assets", userId);
  if (logoFiles.length) await admin.storage.from("brand-assets").remove(logoFiles);

  if (everything) {
    const imageFiles = await filesUnder(admin, "blog-images", userId);
    if (imageFiles.length) await admin.storage.from("blog-images").remove(imageFiles);
    const posts = await admin.from("blog_posts").delete().eq("owner_id", userId);
    // Tokens go with their connection (on delete cascade).
    const channels = await admin.from("channel_connections").delete().eq("owner_id", userId);
    if (posts.error || channels.error) return { error: "Some data couldn't be deleted. Please try again." };
  }

  const { error } = await admin.from("businesses").delete().eq("owner_id", userId);
  if (error) return { error: "The organization couldn't be deleted. Please try again." };

  refresh();
  redirect("/app"); // no business row: onboarding opens
}
