import { cache } from "react";
import { refreshStoredCredential } from "@/lib/channels/refresh";
import { encryptionKey, openCredential } from "@/lib/channels/token-crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Live Instagram data for the signed-in user's connected account, read on the
 * server with the credential stored by the channel OAuth flow
 * (lib/channels). The token is decrypted here only, never sent to the client.
 */

export type InstagramError = "not_configured" | "not_connected" | "reconnect" | "instagram_error" | "unauthorized";

export type InstagramMedia = {
  id: string;
  caption: string | null;
  type: string;
  image: string | null;
  permalink: string | null;
  timestamp: string | null;
  likes: number | null;
  comments: number | null;
};

export type InstagramProfile = {
  username: string;
  name: string | null;
  account_type: string | null;
  avatar_url: string | null;
  followers_count: number | null;
  follows_count: number | null;
  media_count: number | null;
  synced_at: string;
};

type Result = { ok: true; profile: InstagramProfile; media: InstagramMedia[] } | { ok: false; error: InstagramError };

/** Pinned like the provider (lib/channels/providers/instagram.ts). */
const GRAPH = "https://graph.instagram.com/v27.0";

class IgError extends Error {
  constructor(readonly reconnect: boolean) {
    super("instagram");
  }
}

async function graph(path: string, params: Record<string, string>, token: string) {
  const url = new URL(`${GRAPH}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000) });
  } catch {
    throw new IgError(false);
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const error = body?.error as { code?: number } | undefined;
  // 190 = invalid or expired token: only a new login fixes it.
  if (!res.ok || error) throw new IgError(res.status === 401 || error?.code === 190);
  return body ?? {};
}

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Fresh profile and the 12 most recent posts (deduped per request). Also saves the profile numbers. */
export const syncInstagram = cache(async (): Promise<Result> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { ok: false, error: "unauthorized" };
  const admin = createAdminClient();
  const key = encryptionKey();
  if (!admin || !key) return { ok: false, error: "not_configured" };

  // Keeps the 60-day token alive; a no-op until it's due.
  const refreshed = await refreshStoredCredential(userId, "instagram");
  if (!refreshed.ok) {
    if (refreshed.error === "not_connected") return { ok: false, error: "not_connected" };
    if (refreshed.error === "reconnect_required") return { ok: false, error: "reconnect" };
    if (refreshed.error === "server_not_configured") return { ok: false, error: "not_configured" };
    // A failed refresh isn't fatal while the current token still works.
  }

  const { data: connection } = await admin
    .from("channel_connections")
    .select("id, channel_tokens(access_token)")
    .eq("owner_id", userId)
    .eq("platform", "instagram")
    .maybeSingle();
  const sealed = (connection?.channel_tokens as { access_token: string } | null)?.access_token;
  if (!connection || !sealed) return { ok: false, error: "not_connected" };
  let token: string;
  try {
    token = openCredential(sealed, key).accessToken;
  } catch {
    return { ok: false, error: "reconnect" };
  }

  try {
    const [me, list] = await Promise.all([
      graph("/me", { fields: "user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count" }, token),
      graph("/me/media", { fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count", limit: "12" }, token),
    ]);
    const now = new Date().toISOString();
    const profile: InstagramProfile = {
      username: str(me.username) ?? "",
      name: str(me.name),
      account_type: str(me.account_type),
      avatar_url: str(me.profile_picture_url),
      followers_count: int(me.followers_count),
      follows_count: int(me.follows_count),
      media_count: int(me.media_count),
      synced_at: now,
    };
    const items = Array.isArray(list.data) ? (list.data as Record<string, unknown>[]) : [];
    const media: InstagramMedia[] = items.map((m) => ({
      id: String(m.id ?? ""),
      caption: str(m.caption),
      type: str(m.media_type) ?? "IMAGE",
      image: m.media_type === "VIDEO" ? str(m.thumbnail_url) : (str(m.media_url) ?? str(m.thumbnail_url)),
      permalink: str(m.permalink),
      timestamp: str(m.timestamp),
      likes: int(m.like_count),
      comments: int(m.comments_count),
    }));
    if (profile.username) {
      await admin.from("channel_connections").update({ ...profile }).eq("id", connection.id);
    }
    return { ok: true, profile, media };
  } catch (error) {
    return { ok: false, error: error instanceof IgError && error.reconnect ? "reconnect" : "instagram_error" };
  }
});
