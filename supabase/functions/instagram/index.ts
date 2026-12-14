// Supabase Edge Function: instagram
//
// Connects a user's Instagram professional account through the official
// "Instagram API with Instagram Login" (OAuth), keeps its token, and reads the
// profile and recent posts. Deployed with verify_jwt = true; every action acts
// for the signed-in user who called it.
//
// Actions (POST JSON { action, ... }):
//   authorize  { redirect_uri, state } → { ok, url }  Instagram consent URL
//   connect    { code, redirect_uri }  → { ok, username }  code → long-lived token, profile saved
//   sync                               → { ok, profile, media }  fresh profile + 12 recent posts
//   disconnect                         → { ok }
//
// Secrets (Supabase → Edge Functions → Secrets): INSTAGRAM_APP_ID and
// INSTAGRAM_APP_SECRET from the Meta app's "Instagram API with Instagram
// Login" settings. Without them every action answers { ok: false, error: "not_configured" }.
//
// Tokens are stored in public.channel_tokens, which only the service role can
// read; they never leave this function.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRAPH = "https://graph.instagram.com/v27.0";
const SCOPES = ["instagram_business_basic"];
const PROFILE_FIELDS = "user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count";
const MEDIA_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";
// Long-lived tokens last 60 days and can be refreshed once they're a day old.
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const APP_ID = Deno.env.get("INSTAGRAM_APP_ID") ?? "";
const APP_SECRET = Deno.env.get("INSTAGRAM_APP_SECRET") ?? "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Json = Record<string, unknown>;

function json(body: Json, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

class IgError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

/** Calls Instagram; maps expired/revoked tokens to code "reconnect". */
async function ig(url: string | URL, init?: RequestInit): Promise<Json> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  const body = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok || body.error || body.error_type) {
    const err = (body.error ?? body) as Json;
    const code = Number(err.code);
    const message = String(err.message ?? err.error_message ?? `Instagram returned ${res.status}`);
    throw new IgError(message, code === 190 || res.status === 401 ? "reconnect" : "instagram_error");
  }
  return body;
}

/** Single-object endpoints (token exchange, /me) sometimes wrap it in { data: [ ... ] }. */
function single(body: Json): Json {
  return Array.isArray(body.data) && body.data[0] && typeof body.data[0] === "object" ? (body.data[0] as Json) : body;
}

/** Redirect URIs must be our own OAuth callback route over https (or localhost in dev). */
function validRedirect(uri: unknown): uri is string {
  if (typeof uri !== "string") return false;
  try {
    const u = new URL(uri);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    return (u.protocol === "https:" || (local && u.protocol === "http:")) && u.pathname === "/channels/instagram/callback" && !u.search;
  } catch {
    return false;
  }
}

async function profile(token: string) {
  const url = new URL(`${GRAPH}/me`);
  url.searchParams.set("fields", PROFILE_FIELDS);
  url.searchParams.set("access_token", token);
  return single(await ig(url));
}

function profileRow(p: Json) {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
  const s = (v: unknown, max: number) => (typeof v === "string" && v ? v.slice(0, max) : null);
  return {
    external_id: String(p.user_id ?? p.id ?? "").slice(0, 64),
    username: s(p.username, 64) ?? "",
    name: s(p.name, 200),
    account_type: s(p.account_type, 40),
    avatar_url: s(p.profile_picture_url, 2048),
    followers_count: n(p.followers_count),
    follows_count: n(p.follows_count),
    media_count: n(p.media_count),
    synced_at: new Date().toISOString(),
  };
}

async function connect(userId: string, code: string, redirectUri: string) {
  // 1. Authorization code → short-lived token (1 hour).
  const short = single(await ig("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code: code.replace(/#_$/, ""),
    }),
  }));
  // 2. Short-lived → long-lived token (60 days).
  const exchange = new URL("https://graph.instagram.com/access_token");
  exchange.searchParams.set("grant_type", "ig_exchange_token");
  exchange.searchParams.set("client_secret", APP_SECRET);
  exchange.searchParams.set("access_token", String(short.access_token));
  const long = await ig(exchange);
  const token = String(long.access_token);
  const expiresAt = new Date(Date.now() + Number(long.expires_in ?? 5184000) * 1000).toISOString();

  // 3. Profile, then save both rows.
  const row = profileRow(await profile(token));
  if (!row.external_id || !row.username) throw new IgError("Instagram didn't return a profile.", "instagram_error");
  const { data, error } = await admin
    .from("channel_connections")
    .upsert({ owner_id: userId, platform: "instagram", ...row, connected_at: new Date().toISOString() }, { onConflict: "owner_id,platform" })
    .select("id")
    .single();
  if (error) throw error;
  const { error: tokenError } = await admin
    .from("channel_tokens")
    .upsert({ connection_id: data.id, access_token: token, expires_at: expiresAt, refreshed_at: new Date().toISOString() });
  if (tokenError) throw tokenError;
  return row.username;
}

async function tokenFor(userId: string) {
  const { data: conn } = await admin
    .from("channel_connections")
    .select("id, channel_tokens(access_token, refreshed_at)")
    .eq("owner_id", userId)
    .eq("platform", "instagram")
    .maybeSingle();
  const t = conn?.channel_tokens as unknown as { access_token: string; refreshed_at: string } | null;
  if (!conn || !t) return null;
  let token = t.access_token;
  // Keep the token alive: refresh it weekly (allowed once it's 24h old).
  if (Date.now() - new Date(t.refreshed_at).getTime() > REFRESH_AFTER_MS) {
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", token);
    try {
      const fresh = await ig(url);
      token = String(fresh.access_token);
      await admin.from("channel_tokens").update({
        access_token: token,
        expires_at: new Date(Date.now() + Number(fresh.expires_in ?? 5184000) * 1000).toISOString(),
        refreshed_at: new Date().toISOString(),
      }).eq("connection_id", conn.id);
    } catch (e) {
      if (e instanceof IgError && e.code === "reconnect") throw e;
      // Transient: keep using the current token.
    }
  }
  return { id: conn.id as string, token };
}

async function sync(userId: string) {
  const conn = await tokenFor(userId);
  if (!conn) return { ok: false, error: "not_connected" };
  const row = profileRow(await profile(conn.token));
  await admin.from("channel_connections").update(row).eq("id", conn.id);
  const url = new URL(`${GRAPH}/me/media`);
  url.searchParams.set("fields", MEDIA_FIELDS);
  url.searchParams.set("limit", "12");
  url.searchParams.set("access_token", conn.token);
  const media = await ig(url);
  const items = (Array.isArray(media.data) ? media.data : []) as Json[];
  return {
    ok: true,
    profile: row,
    media: items.map((m) => ({
      id: String(m.id),
      caption: typeof m.caption === "string" ? m.caption.slice(0, 300) : null,
      type: String(m.media_type ?? "IMAGE"),
      image: (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url) ?? m.thumbnail_url ?? null,
      permalink: m.permalink ?? null,
      timestamp: m.timestamp ?? null,
      likes: typeof m.like_count === "number" ? m.like_count : null,
      comments: typeof m.comments_count === "number" ? m.comments_count : null,
    })),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);

  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const { data: auth } = await admin.auth.getUser(jwt);
  const userId = auth.user?.id;
  if (!userId) return json({ ok: false, error: "unauthorized" }, 401);

  let body: Json;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  if (!APP_ID || !APP_SECRET) return json({ ok: false, error: "not_configured" });

  try {
    switch (body.action) {
      case "authorize": {
        if (!validRedirect(body.redirect_uri) || typeof body.state !== "string" || body.state.length < 16) {
          return json({ ok: false, error: "bad_request" }, 400);
        }
        const url = new URL("https://www.instagram.com/oauth/authorize");
        url.searchParams.set("client_id", APP_ID);
        url.searchParams.set("redirect_uri", body.redirect_uri);
        url.searchParams.set("response_type", "code");
        url.searchParams.set("scope", SCOPES.join(","));
        url.searchParams.set("state", body.state);
        return json({ ok: true, url: url.toString() });
      }
      case "connect": {
        if (!validRedirect(body.redirect_uri) || typeof body.code !== "string" || !body.code) {
          return json({ ok: false, error: "bad_request" }, 400);
        }
        return json({ ok: true, username: await connect(userId, body.code, body.redirect_uri) });
      }
      case "sync":
        return json(await sync(userId));
      case "disconnect": {
        // Cascades to the token row.
        await admin.from("channel_connections").delete().eq("owner_id", userId).eq("platform", "instagram");
        return json({ ok: true });
      }
      default:
        return json({ ok: false, error: "bad_request" }, 400);
    }
  } catch (e) {
    if (e instanceof IgError) {
      console.error("instagram:", e.code, e.message);
      return json({ ok: false, error: e.code });
    }
    console.error("instagram:", e);
    return json({ ok: false, error: "server_error" }, 500);
  }
});
