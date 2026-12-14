import { getProvider } from "./providers";
import { stripCode } from "./oauth-http";
import { createPkce, issueState, matchState } from "./oauth-state";
import { OAuthFailure, type ExchangeResult } from "./oauth-types";
import { channelServerReady, encryptionKey, stateSigningKey } from "./token-crypto";

const CANCELLED = new Set(["access_denied", "user_denied", "user_cancelled_login", "user_cancelled_authorize"]);

export function oauthRedirectUri(origin: string, platform: string): string {
  const base = (process.env.OAUTH_REDIRECT_BASE_URL || origin).replace(/\/$/, "");
  return `${base}/api/channels/${platform}/callback`;
}

export function beginConnect(input: {
  platform: string;
  userId: string;
  redirectUri: string;
  now: number;
  reconnect: boolean;
}): { error: "unsupported" | "not_configured" | "server_not_configured" } | { authorizationUrl: string; cookie: string } {
  const provider = getProvider(input.platform);
  if (!provider) return { error: "unsupported" };
  if (!provider.configured()) return { error: "not_configured" };
  const key = encryptionKey();
  if (!key || !channelServerReady()) return { error: "server_not_configured" };

  const pkce = provider.pkce ? createPkce() : undefined;
  const issued = issueState({
    userId: input.userId,
    platform: input.platform,
    now: input.now,
    signingKey: stateSigningKey(key),
    codeVerifier: pkce?.verifier,
  });
  try {
    const authorizationUrl = provider.authorizationUrl({
      redirectUri: input.redirectUri,
      state: issued.urlState,
      codeChallenge: pkce?.challenge,
      reconnect: input.reconnect,
    });
    return { authorizationUrl, cookie: issued.cookie };
  } catch (error) {
    if (error instanceof OAuthFailure && error.code === "not_configured") return { error: "not_configured" };
    return { error: "not_configured" };
  }
}

export async function finishConnect(input: {
  platform: string;
  userId: string;
  redirectUri: string;
  urlState: string | null;
  cookieState: string | null;
  code: string | null;
  providerError: string | null;
  now: number;
}): Promise<{ ok: false; error: string } | ({ ok: true } & ExchangeResult)> {
  const provider = getProvider(input.platform);
  if (!provider) return { ok: false, error: "unsupported" };
  if (!provider.configured()) return { ok: false, error: "not_configured" };
  const key = encryptionKey();
  if (!key || !channelServerReady()) return { ok: false, error: "server_not_configured" };

  if (input.providerError) {
    return { ok: false, error: CANCELLED.has(input.providerError) ? "access_denied" : "token_exchange" };
  }
  if (!input.urlState || !input.cookieState) return { ok: false, error: "invalid_state" };

  const matched = matchState({
    urlState: input.urlState,
    cookieState: input.cookieState,
    signingKey: stateSigningKey(key),
    userId: input.userId,
    platform: input.platform,
    now: input.now,
    pkce: provider.pkce,
  });
  if (!matched.ok) return { ok: false, error: "invalid_state" };

  const code = stripCode(input.code);
  if (!code) return { ok: false, error: "missing_code" };

  try {
    const exchanged = await provider.exchange({
      code,
      redirectUri: input.redirectUri,
      codeVerifier: matched.codeVerifier,
    });
    return { ok: true, ...exchanged };
  } catch (error) {
    if (error instanceof OAuthFailure) {
      if (error.code === "profile") return { ok: false, error: "profile" };
      if (error.code === "not_configured") return { ok: false, error: "not_configured" };
    }
    console.error(`channel oauth ${input.platform} exchange failed`);
    return { ok: false, error: "token_exchange" };
  }
}
