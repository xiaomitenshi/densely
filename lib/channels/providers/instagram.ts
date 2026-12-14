import {
  accountProfile,
  clientCredentials,
  expiresAtFromSeconds,
  readNumber,
  readString,
  sendForJson,
  unwrapData,
} from "../oauth-http";
import { OAuthFailure, type OAuthProvider, type StoredCredential } from "../oauth-types";

/** Pinned to the version in Meta's current "Get started" guide. */
const GRAPH = "https://graph.instagram.com/v27.0";
const DAY_MS = 24 * 60 * 60 * 1000;

const SCOPES = "instagram_business_basic,instagram_business_content_publish";

function creds() {
  return clientCredentials("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET");
}

async function profileFor(accessToken: string) {
  const full = await graphMe(accessToken, "user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count");
  const basic = full ?? (await graphMe(accessToken, "user_id,username"));
  if (!basic) throw new OAuthFailure("profile");
  return accountProfile({
    externalId: readString(basic.user_id) ?? readString(basic.id),
    username: readString(basic.username),
    name: readString(basic.name),
    accountType: readString(basic.account_type),
    avatarUrl: readString(basic.profile_picture_url),
    followersCount: readNumber(basic.followers_count),
    followsCount: readNumber(basic.follows_count),
    mediaCount: readNumber(basic.media_count),
  });
}

async function graphMe(accessToken: string, fields: string) {
  const url = new URL(`${GRAPH}/me`);
  url.searchParams.set("fields", fields);
  url.searchParams.set("access_token", accessToken);
  const body = await sendForJson(url.toString(), { method: "GET" });
  return unwrapData(body);
}

async function longLived(shortToken: string, secret: string): Promise<{ accessToken: string; expiresAt: string | null }> {
  const url = new URL("https://graph.instagram.com/access_token");
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("access_token", shortToken);
  const body = unwrapData(await sendForJson(url.toString(), { method: "GET" }));
  const accessToken = body ? readString(body.access_token) : null;
  if (!accessToken) throw new OAuthFailure("token_exchange");
  return { accessToken, expiresAt: expiresAtFromSeconds(body ? readNumber(body.expires_in) : null) };
}

export const instagram: OAuthProvider = {
  id: "instagram",
  clientIdEnv: "INSTAGRAM_APP_ID",
  clientSecretEnv: "INSTAGRAM_APP_SECRET",
  setupNote: "Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET from the Meta app's Instagram business login settings.",
  pkce: false,
  longLived: true,
  minRefreshAgeMs: DAY_MS,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.searchParams.set("client_id", client.id);
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", input.state);
    // Hide the Facebook Login button. This flow is Instagram Login only.
    url.searchParams.set("enable_fb_login", "false");
    if (input.reconnect) url.searchParams.set("force_reauth", "true");
    return url.toString();
  },
  async exchange(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const body = new FormData();
    body.set("client_id", client.id);
    body.set("client_secret", client.secret);
    body.set("grant_type", "authorization_code");
    body.set("redirect_uri", input.redirectUri);
    body.set("code", input.code);
    const token = unwrapData(await sendForJson("https://api.instagram.com/oauth/access_token", { method: "POST", body }));
    const shortToken = token ? readString(token.access_token) : null;
    if (!shortToken) throw new OAuthFailure("token_exchange");
    const long = await longLived(shortToken, client.secret);
    const profile = await profileFor(long.accessToken);
    return { credential: { accessToken: long.accessToken }, expiresAt: long.expiresAt, profile };
  },
  async refresh(credential: StoredCredential) {
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", credential.accessToken);
    const body = unwrapData(await sendForJson(url.toString(), { method: "GET" }));
    const accessToken = body ? readString(body.access_token) : null;
    if (!accessToken) throw new OAuthFailure("refresh");
    return { credential: { accessToken }, expiresAt: expiresAtFromSeconds(body ? readNumber(body.expires_in) : null) };
  },
};
