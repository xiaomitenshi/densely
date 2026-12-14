import { createAdminClient } from "@/lib/supabase/admin";
import { getProvider } from "./providers";
import { OAuthFailure, type StoredCredential } from "./oauth-types";
import { encryptionKey, openCredential, sealCredential } from "./token-crypto";

const LONG_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SHORT_WINDOW_MS = 5 * 60 * 1000;

/**
 * Whether a stored credential should be refreshed now.
 * Long-lived tokens (about 60 days) refresh inside the last week.
 * Short-lived tokens refresh inside the last five minutes.
 * Providers with a minimum age (Instagram, Threads) are left alone until then,
 * unless the token is already expired.
 */
export function refreshDecision(input: {
  now: number;
  expiresAt: number | null;
  refreshedAt: number;
  minRefreshAgeMs?: number;
  longLived: boolean;
}): "refresh" | "skip" {
  const age = input.now - input.refreshedAt;
  const expired = input.expiresAt != null && input.expiresAt <= input.now;
  const window = input.longLived ? LONG_WINDOW_MS : SHORT_WINDOW_MS;
  const due = input.expiresAt == null || input.expiresAt - input.now <= window;
  if (!due && !expired) return "skip";
  if (input.minRefreshAgeMs && age < input.minRefreshAgeMs && !expired) return "skip";
  return "refresh";
}

export type RefreshOutcome =
  | { ok: true; skipped: boolean }
  | { ok: false; error: "unsupported" | "server_not_configured" | "not_connected" | "reconnect_required" | "refresh" };

/**
 * Refresh one stored credential for a user. Call this before publishing.
 * Instagram and Threads long-lived tokens last about 60 days and can be
 * refreshed once they are 24 hours old. They cannot be refreshed after they expire.
 */
export async function refreshStoredCredential(userId: string, platform: string): Promise<RefreshOutcome> {
  const provider = getProvider(platform);
  if (!provider) return { ok: false, error: "unsupported" };
  const key = encryptionKey();
  const admin = createAdminClient();
  if (!key || !admin) return { ok: false, error: "server_not_configured" };

  const connection = await admin
    .from("channel_connections")
    .select("id")
    .eq("owner_id", userId)
    .eq("platform", platform)
    .maybeSingle();
  if (connection.error || !connection.data) return { ok: false, error: "not_connected" };

  const token = await admin
    .from("channel_tokens")
    .select("access_token, expires_at, refreshed_at")
    .eq("connection_id", connection.data.id)
    .maybeSingle();
  if (token.error || !token.data) return { ok: false, error: "not_connected" };

  const now = Date.now();
  const expiresMs = token.data.expires_at ? new Date(token.data.expires_at).getTime() : null;
  const refreshedMs = new Date(token.data.refreshed_at).getTime();
  if (
    refreshDecision({
      now,
      expiresAt: expiresMs != null && !Number.isNaN(expiresMs) ? expiresMs : null,
      refreshedAt: Number.isNaN(refreshedMs) ? 0 : refreshedMs,
      minRefreshAgeMs: provider.minRefreshAgeMs,
      longLived: provider.longLived,
    }) === "skip"
  ) {
    return { ok: true, skipped: true };
  }

  let credential: StoredCredential;
  try {
    credential = openCredential(token.data.access_token, key);
  } catch {
    return { ok: false, error: "reconnect_required" };
  }

  try {
    const next = await provider.refresh(credential);
    const saved = await admin
      .from("channel_tokens")
      .update({
        access_token: sealCredential(next.credential, key),
        expires_at: next.expiresAt,
        refreshed_at: new Date(now).toISOString(),
      })
      .eq("connection_id", connection.data.id);
    if (saved.error) return { ok: false, error: "refresh" };
    return { ok: true, skipped: false };
  } catch (error) {
    if (error instanceof OAuthFailure && error.code === "reconnect_required") {
      return { ok: false, error: "reconnect_required" };
    }
    console.error(`channel oauth ${platform} refresh failed`);
    return { ok: false, error: "refresh" };
  }
}
