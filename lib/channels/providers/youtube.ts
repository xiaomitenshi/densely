import {
  accountProfile,
  asRecord,
  clientCredentials,
  expiresAtFromSeconds,
  formBody,
  readString,
  sendForJson,
} from "../oauth-http";
import { OAuthFailure, type OAuthProvider, type StoredCredential } from "../oauth-types";

const SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"].join(" ");

function creds() {
  return clientCredentials("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
}

async function googleToken(fields: Record<string, string>) {
  return asRecord(
    await sendForJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody(fields),
    }),
  );
}

function keptRefresh(body: Record<string, unknown> | null, previous: StoredCredential): StoredCredential {
  const accessToken = body ? readString(body.access_token) : null;
  if (!body || !accessToken) throw new OAuthFailure("refresh");
  const refreshToken = readString(body.refresh_token) ?? previous.refreshToken;
  return refreshToken ? { accessToken, refreshToken } : { accessToken };
}

export const youtube: OAuthProvider = {
  id: "youtube",
  clientIdEnv: "GOOGLE_CLIENT_ID",
  clientSecretEnv: "GOOGLE_CLIENT_SECRET",
  setupNote: "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from a Google Cloud OAuth client with the YouTube Data API enabled.",
  pkce: false,
  longLived: false,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", client.id);
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", input.state);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    // consent makes Google return a refresh token again on reconnect.
    url.searchParams.set("prompt", "consent");
    return url.toString();
  },
  async exchange(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const token = await googleToken({
      client_id: client.id,
      client_secret: client.secret,
      code: input.code,
      grant_type: "authorization_code",
      redirect_uri: input.redirectUri,
    });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("token_exchange");
    const refreshToken = readString(token.refresh_token) ?? undefined;
    const channel = asRecord(
      await sendForJson("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    );
    const item = asRecord(Array.isArray(channel?.items) ? channel.items[0] : null);
    const snippet = asRecord(item?.snippet);
    const thumbs = asRecord(asRecord(snippet?.thumbnails)?.default);
    if (!item) throw new OAuthFailure("profile");
    const customUrl = readString(snippet?.customUrl);
    return {
      credential: refreshToken ? { accessToken, refreshToken } : { accessToken },
      expiresAt: expiresAtFromSeconds(typeof token.expires_in === "number" ? token.expires_in : null),
      profile: accountProfile({
        externalId: readString(item.id),
        username: customUrl?.replace(/^@/, "") || readString(snippet?.title),
        name: readString(snippet?.title),
        avatarUrl: readString(thumbs?.url),
      }),
    };
  },
  async refresh(credential) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    if (!credential.refreshToken) throw new OAuthFailure("reconnect_required");
    const token = await googleToken({
      client_id: client.id,
      client_secret: client.secret,
      refresh_token: credential.refreshToken,
      grant_type: "refresh_token",
    });
    return {
      credential: keptRefresh(token, credential),
      expiresAt: expiresAtFromSeconds(token && typeof token.expires_in === "number" ? token.expires_in : null),
    };
  },
};
