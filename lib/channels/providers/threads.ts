import {
  accountProfile,
  clientCredentials,
  expiresAtFromSeconds,
  readNumber,
  readString,
  sendForJson,
  unwrapData,
} from "../oauth-http";
import { OAuthFailure, type OAuthProvider } from "../oauth-types";

const DAY_MS = 24 * 60 * 60 * 1000;
const SCOPES = "threads_basic,threads_content_publish";

function creds() {
  return clientCredentials("THREADS_APP_ID", "THREADS_APP_SECRET");
}

export const threads: OAuthProvider = {
  id: "threads",
  clientIdEnv: "THREADS_APP_ID",
  clientSecretEnv: "THREADS_APP_SECRET",
  setupNote: "Add THREADS_APP_ID and THREADS_APP_SECRET. Use the Threads app id, not the Facebook app id.",
  pkce: false,
  longLived: true,
  minRefreshAgeMs: DAY_MS,
  configured: () => creds() !== null,
  authorizationUrl(input) {
    const client = creds();
    if (!client) throw new OAuthFailure("not_configured");
    const url = new URL("https://threads.com/oauth/authorize");
    url.searchParams.set("client_id", client.id);
    url.searchParams.set("redirect_uri", input.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", input.state);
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
    const token = unwrapData(await sendForJson("https://graph.threads.com/oauth/access_token", { method: "POST", body }));
    const shortToken = token ? readString(token.access_token) : null;
    if (!shortToken) throw new OAuthFailure("token_exchange");

    const exchangeUrl = new URL("https://graph.threads.com/access_token");
    exchangeUrl.searchParams.set("grant_type", "th_exchange_token");
    exchangeUrl.searchParams.set("client_secret", client.secret);
    exchangeUrl.searchParams.set("access_token", shortToken);
    const long = unwrapData(await sendForJson(exchangeUrl.toString(), { method: "GET" }));
    const accessToken = long ? readString(long.access_token) : null;
    if (!accessToken) throw new OAuthFailure("token_exchange");

    const profileUrl = new URL("https://graph.threads.com/v1.0/me");
    profileUrl.searchParams.set("fields", "id,username");
    profileUrl.searchParams.set("access_token", accessToken);
    const me = unwrapData(await sendForJson(profileUrl.toString(), { method: "GET" }));
    if (!me) throw new OAuthFailure("profile");
    return {
      credential: { accessToken },
      expiresAt: expiresAtFromSeconds(long ? readNumber(long.expires_in) : null),
      profile: accountProfile({
        externalId: readString(me.id),
        username: readString(me.username),
      }),
    };
  },
  async refresh(credential) {
    const url = new URL("https://graph.threads.com/refresh_access_token");
    url.searchParams.set("grant_type", "th_refresh_token");
    url.searchParams.set("access_token", credential.accessToken);
    const body = unwrapData(await sendForJson(url.toString(), { method: "GET" }));
    const accessToken = body ? readString(body.access_token) : null;
    if (!accessToken) throw new OAuthFailure("refresh");
    return { credential: { accessToken }, expiresAt: expiresAtFromSeconds(body ? readNumber(body.expires_in) : null) };
  },
};
