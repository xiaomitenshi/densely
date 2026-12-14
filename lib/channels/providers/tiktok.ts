import {
  accountProfile,
  asRecord,
  clientCredentials,
  expiresAtFromSeconds,
  formBody,
  readNumber,
  readString,
  sendForJson,
} from "../oauth-http";
import { OAuthFailure, type OAuthProvider } from "../oauth-types";

const SCOPES = "user.info.basic,video.publish";

function creds() {
  return clientCredentials("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET");
}

async function tikTokToken(fields: Record<string, string>) {
  const body = asRecord(
    await sendForJson("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody(fields),
    }),
  );
  const error = readString(body?.error);
  if (!body || (error && error !== "ok")) return null;
  return body;
}

export const tiktok: OAuthProvider = {
  id: "tiktok",
  clientIdEnv: "TIKTOK_CLIENT_KEY",
  clientSecretEnv: "TIKTOK_CLIENT_SECRET",
  setupNote: "Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET from a TikTok Login Kit app.",
  pkce: false,
  longLived: false,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
    url.searchParams.set("client_key", client.id);
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("state", input.state);
    url.searchParams.set("disable_auto_auth", "1");
    return url.toString();
  },
  async exchange(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const token = await tikTokToken({
      client_key: client.id,
      client_secret: client.secret,
      code: input.code,
      grant_type: "authorization_code",
      redirect_uri: input.redirectUri,
    });
    const accessToken = token ? readString(token.access_token) : null;
    const openId = token ? readString(token.open_id) : null;
    if (!token || !accessToken || !openId) throw new OAuthFailure("token_exchange");

    const info = asRecord(
      await sendForJson("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url", {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    );
    const user = asRecord(asRecord(info?.data)?.user);
    const displayName = readString(user?.display_name);
    const refreshToken = readString(token.refresh_token) ?? undefined;
    return {
      credential: refreshToken ? { accessToken, refreshToken } : { accessToken },
      expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)),
      profile: accountProfile({
        externalId: readString(user?.open_id) ?? openId,
        username: displayName ?? "TikTok",
        name: displayName,
        avatarUrl: readString(user?.avatar_url),
      }),
    };
  },
  async refresh(credential) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    if (!credential.refreshToken) throw new OAuthFailure("reconnect_required");
    const token = await tikTokToken({
      client_key: client.id,
      client_secret: client.secret,
      grant_type: "refresh_token",
      refresh_token: credential.refreshToken,
    });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("refresh");
    // TikTok rotates the refresh token. The previous one stops working.
    const refreshToken = readString(token.refresh_token) ?? credential.refreshToken;
    return { credential: { accessToken, refreshToken }, expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)) };
  },
};
