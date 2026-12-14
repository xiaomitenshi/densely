import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AccountProfile, StoredCredential } from "./oauth-types";
import { encryptionKey, sealCredential } from "./token-crypto";

/** Columns the signed-in user may see. Tokens live in channel_tokens and are not here. */
export const CONNECTION_PUBLIC_COLUMNS = "platform, username, name, connected_at, account_type";

export type ListedConnection = {
  platform: string;
  username: string;
  name: string | null;
  connectedAt: string;
  accountType: string | null;
};

export async function listConnections(): Promise<{ rows: ListedConnection[]; loadError: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("channel_connections").select(CONNECTION_PUBLIC_COLUMNS);
  if (error) {
    console.error("list channel connections", error.code);
    return { rows: [], loadError: true };
  }
  return {
    loadError: false,
    rows: (data ?? []).map((row) => ({
      platform: row.platform,
      username: row.username,
      name: row.name,
      connectedAt: row.connected_at,
      accountType: row.account_type,
    })),
  };
}

export async function saveConnection(
  userId: string,
  platform: string,
  profile: AccountProfile,
  credential: StoredCredential,
  expiresAt: string | null,
): Promise<{ ok: true } | { error: "server_not_configured" | "save_failed" | "migration_required" }> {
  const admin = createAdminClient();
  const key = encryptionKey();
  if (!admin || !key) return { error: "server_not_configured" };

  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("channel_connections")
    .upsert(
      {
        owner_id: userId,
        platform,
        external_id: profile.externalId,
        username: profile.username,
        name: profile.name,
        account_type: profile.accountType,
        avatar_url: profile.avatarUrl,
        followers_count: profile.followersCount,
        follows_count: profile.followsCount,
        media_count: profile.mediaCount,
        connected_at: now,
        synced_at: now,
      },
      { onConflict: "owner_id,platform" },
    )
    .select("id")
    .single();

  if (error || !data) {
    console.error("channel connection upsert", error?.code);
    if (error?.code === "23514") return { error: "migration_required" };
    return { error: "save_failed" };
  }

  const token = await admin.from("channel_tokens").upsert({
    connection_id: data.id,
    access_token: sealCredential(credential, key),
    expires_at: expiresAt,
    refreshed_at: now,
  });
  if (token.error) {
    console.error("channel token upsert", token.error.code);
    return { error: "save_failed" };
  }
  return { ok: true };
}

export async function deleteConnection(
  userId: string,
  platform: string,
): Promise<{ ok: true } | { error: "server_not_configured" | "save_failed" }> {
  const admin = createAdminClient();
  if (!admin) return { error: "server_not_configured" };
  const { error } = await admin.from("channel_connections").delete().eq("owner_id", userId).eq("platform", platform);
  if (error) {
    console.error("channel disconnect", error.code);
    return { error: "save_failed" };
  }
  return { ok: true };
}
