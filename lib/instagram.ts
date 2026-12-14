import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * Server-side calls to the `instagram` Edge Function, made with the signed-in
 * user's session. The function holds the Meta app secret and the tokens; this
 * app only ever sees profile data and posts.
 */

export type InstagramError = "not_configured" | "not_connected" | "reconnect" | "instagram_error" | "bad_request" | "unauthorized" | "server_error";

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

type Result<T> = ({ ok: true } & T) | { ok: false; error: InstagramError };

export async function callInstagram<T extends object>(body: Record<string, unknown>): Promise<Result<T>> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<Result<T>>("instagram", { body });
  if (error || !data) return { ok: false, error: "server_error" };
  return data;
}

/** Fresh profile and the 12 most recent posts (deduped per request). */
export const syncInstagram = cache(() => callInstagram<{ profile: InstagramProfile; media: InstagramMedia[] }>({ action: "sync" }));

/** Where Instagram sends the user back; must be registered in the Meta app. */
export function instagramRedirectUri(requestOrigin: string) {
  const origin = (process.env.APP_URL ?? requestOrigin).replace(/\/$/, "");
  return `${origin}/channels/instagram/callback`;
}

export const OAUTH_STATE_COOKIE = "ig_oauth_state";

/** Messages for the ?instagram= status the OAuth routes redirect back with. */
export const INSTAGRAM_STATUS: Record<string, { tone: "ok" | "error"; text: string }> = {
  connected: { tone: "ok", text: "Instagram is connected." },
  denied: { tone: "error", text: "Instagram connection was cancelled." },
  expired: { tone: "error", text: "That connection attempt expired. Please try again." },
  not_configured: {
    tone: "error",
    text: "Instagram isn't set up for this workspace yet: the Meta app ID and secret haven't been added.",
  },
  error: { tone: "error", text: "We couldn't connect Instagram. Make sure it's a professional (business or creator) account and try again." },
};
