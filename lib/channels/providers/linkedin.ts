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

const SCOPES = "openid profile w_member_social";

function creds() {
  return clientCredentials("LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET");
}

async function linkedInToken(fields: Record<string, string>) {
  return asRecord(
    await sendForJson("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody(fields),
    }),
  );
}

export const linkedin: OAuthProvider = {
  id: "linkedin",
  clientIdEnv: "LINKEDIN_CLIENT_ID",
  clientSecretEnv: "LINKEDIN_CLIENT_SECRET",
  setupNote: "Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET. The app needs the Share on LinkedIn product for w_member_social.",
  pkce: false,
  longLived: true,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", client.id);
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("state", input.state);
    url.searchParams.set("scope", SCOPES);
    return url.toString();
  },
  async exchange(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const token = await linkedInToken({
      grant_type: "authorization_code",
      code: input.code,
      client_id: client.id,
      client_secret: client.secret,
      redirect_uri: input.redirectUri,
    });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("token_exchange");
    const me = asRecord(
      await sendForJson("https://api.linkedin.com/v2/userinfo", {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    );
    if (!me) throw new OAuthFailure("profile");
    const sub = readString(me.sub);
    const name = readString(me.name);
    const refreshToken = readString(token.refresh_token) ?? undefined;
    return {
      credential: refreshToken ? { accessToken, refreshToken } : { accessToken },
      expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)),
      profile: accountProfile({
        externalId: sub,
        username: name ?? sub,
        name,
        avatarUrl: readString(me.picture),
      }),
    };
  },
  async refresh(credential) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    if (!credential.refreshToken) throw new OAuthFailure("reconnect_required");
    const token = await linkedInToken({
      grant_type: "refresh_token",
      refresh_token: credential.refreshToken,
      client_id: client.id,
      client_secret: client.secret,
    });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("refresh");
    const refreshToken = readString(token.refresh_token) ?? credential.refreshToken;
    return {
      credential: { accessToken, refreshToken },
      expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)),
    };
  },
};
