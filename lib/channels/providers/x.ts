import {
  accountProfile,
  asRecord,
  basicAuthorization,
  clientCredentials,
  expiresAtFromSeconds,
  formBody,
  readNumber,
  readString,
  sendForJson,
} from "../oauth-http";
import { OAuthFailure, type OAuthProvider } from "../oauth-types";

const SCOPES = "tweet.read tweet.write users.read offline.access media";

function creds() {
  return clientCredentials("X_CLIENT_ID", "X_CLIENT_SECRET");
}

async function xToken(client: { id: string; secret: string }, fields: Record<string, string>) {
  return asRecord(
    await sendForJson("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: basicAuthorization(client.id, client.secret),
      },
      body: formBody(fields),
    }),
  );
}

export const x: OAuthProvider = {
  id: "x",
  clientIdEnv: "X_CLIENT_ID",
  clientSecretEnv: "X_CLIENT_SECRET",
  setupNote: "Add X_CLIENT_ID and X_CLIENT_SECRET from an X app with OAuth 2.0 and user authentication turned on.",
  pkce: true,
  longLived: false,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client || !input.codeChallenge) throw new OAuthFailure("not_configured");
    const url = new URL("https://x.com/i/oauth2/authorize");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", client.id);
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", input.state);
    url.searchParams.set("code_challenge", input.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  },
  async exchange(input) {
    const client = creds();
    if (!client || !input.codeVerifier) throw new OAuthFailure("not_configured");
    const token = await xToken(client, {
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
    });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("token_exchange");
    const me = asRecord(
      await sendForJson("https://api.x.com/2/users/me?user.fields=profile_image_url", {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    );
    const user = asRecord(me?.data);
    if (!user) throw new OAuthFailure("profile");
    const refreshToken = readString(token.refresh_token) ?? undefined;
    return {
      credential: refreshToken ? { accessToken, refreshToken } : { accessToken },
      expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)),
      profile: accountProfile({
        externalId: readString(user.id),
        username: readString(user.username),
        name: readString(user.name),
        avatarUrl: readString(user.profile_image_url),
      }),
    };
  },
  async refresh(credential) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    if (!credential.refreshToken) throw new OAuthFailure("reconnect_required");
    const token = await xToken(client, { grant_type: "refresh_token", refresh_token: credential.refreshToken });
    const accessToken = token ? readString(token.access_token) : null;
    if (!token || !accessToken) throw new OAuthFailure("refresh");
    const refreshToken = readString(token.refresh_token) ?? credential.refreshToken;
    return { credential: { accessToken, refreshToken }, expiresAt: expiresAtFromSeconds(readNumber(token.expires_in)) };
  },
};
