import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { CONNECTION_PUBLIC_COLUMNS } from "./connections";
import { channelErrorMessage } from "./messages";
import { finishConnect, beginConnect } from "./oauth-flow";
import { parseJsonPreservingIds } from "./oauth-http";
import { oauthCookieOptions, openState } from "./oauth-state";
import { channelReadiness, everyChannelHasSetupNote } from "./providers";
import { refreshDecision } from "./refresh";
import { decryptSecret, encryptSecret, encryptionKey, openCredential, sealCredential, stateSigningKey } from "./token-crypto";

const KEY = Buffer.alloc(32, 7);
const KEY_B64 = KEY.toString("base64");
const DAY = 24 * 60 * 60 * 1000;

type EnvKey =
  | "INSTAGRAM_APP_ID"
  | "INSTAGRAM_APP_SECRET"
  | "X_CLIENT_ID"
  | "X_CLIENT_SECRET"
  | "CHANNEL_TOKEN_ENCRYPTION_KEY"
  | "SUPABASE_SECRET_KEY"
  | "OAUTH_REDIRECT_BASE_URL";

const previous = new Map<string, string | undefined>();

function setEnv(values: Partial<Record<EnvKey, string | undefined>>) {
  for (const [key, value] of Object.entries(values)) {
    if (!previous.has(key)) previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

afterEach(() => {
  for (const [key, value] of previous) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  previous.clear();
});

describe("token crypto", () => {
  it("round-trips a credential and does not store the raw token", () => {
    const token = "super-secret-token-value";
    const sealed = sealCredential({ accessToken: token, refreshToken: "refresh-secret" }, KEY);
    assert.equal(sealed.includes(token), false);
    assert.deepEqual(openCredential(sealed, KEY), { accessToken: token, refreshToken: "refresh-secret" });
  });

  it("rejects a tampered ciphertext and a short key", () => {
    const sealed = encryptSecret("hello", KEY);
    const [version, iv, cipher, tag] = sealed.split(".");
    assert.throws(() => decryptSecret([version, iv, cipher, `${tag.slice(0, -1)}A`].join("."), KEY));
    setEnv({ CHANNEL_TOKEN_ENCRYPTION_KEY: Buffer.alloc(16, 1).toString("base64") });
    assert.equal(encryptionKey(), null);
    setEnv({ CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64 });
    assert.equal(encryptionKey()?.length, 32);
  });
});

describe("oauth state", () => {
  it("uses a Lax cookie so the provider redirect can send it back", () => {
    assert.equal(oauthCookieOptions("https:").sameSite, "lax");
    assert.equal(oauthCookieOptions("https:").httpOnly, true);
    assert.equal(oauthCookieOptions("http:").secure, false);
  });

  it("rejects a tampered state, an expired state, and a different user", () => {
    setEnv({
      INSTAGRAM_APP_ID: "123",
      INSTAGRAM_APP_SECRET: "secret",
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    const now = Date.now();
    const started = beginConnect({
      platform: "instagram",
      userId: "user-1",
      redirectUri: "http://localhost:3000/api/channels/instagram/callback",
      now,
      reconnect: false,
    });
    assert.ok(!("error" in started));
    const url = new URL(started.authorizationUrl);
    assert.equal(url.searchParams.get("scope"), "instagram_business_basic,instagram_business_content_publish");
    assert.equal(url.searchParams.get("enable_fb_login"), "false");
    assert.equal(url.searchParams.has("force_reauth"), false);
    const signingKey = stateSigningKey(KEY);
    const cookie = openState(started.cookie, signingKey, now);
    assert.ok(cookie);
    assert.equal(cookie.c, undefined);

    const tampered = `${started.cookie.slice(0, -1)}${started.cookie.endsWith("a") ? "b" : "a"}`;
    assert.equal(openState(tampered, signingKey, now), null);
    assert.equal(openState(started.cookie, signingKey, now + 11 * 60 * 1000), null);

    return finishConnect({
      platform: "instagram",
      userId: "user-2",
      redirectUri: "http://localhost:3000/api/channels/instagram/callback",
      urlState: url.searchParams.get("state"),
      cookieState: started.cookie,
      code: "auth-code",
      providerError: null,
      now,
    }).then((result) => {
      assert.deepEqual(result, { ok: false, error: "invalid_state" });
    });
  });
});

describe("callback handling", () => {
  it("maps a cancelled login without calling the token endpoint", async () => {
    setEnv({
      INSTAGRAM_APP_ID: "123",
      INSTAGRAM_APP_SECRET: "secret",
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    const original = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new Error("fetch should not run"));
    try {
      const result = await finishConnect({
        platform: "instagram",
        userId: "user-1",
        redirectUri: "http://localhost:3000/api/channels/instagram/callback",
        urlState: null,
        cookieState: null,
        code: null,
        providerError: "access_denied",
        now: Date.now(),
      });
      assert.deepEqual(result, { ok: false, error: "access_denied" });
    } finally {
      globalThis.fetch = original;
    }
  });

  it("exchanges a short-lived Instagram token and keeps the long-lived one", async () => {
    setEnv({
      INSTAGRAM_APP_ID: "123",
      INSTAGRAM_APP_SECRET: "secret",
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    const now = Date.now();
    const started = beginConnect({
      platform: "instagram",
      userId: "user-1",
      redirectUri: "http://localhost:3000/api/channels/instagram/callback",
      now,
      reconnect: true,
    });
    assert.ok(!("error" in started));
    const authUrl = new URL(started.authorizationUrl);
    assert.equal(authUrl.searchParams.get("force_reauth"), "true");

    const bigId = "17841405893187218123";
    const original = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes("api.instagram.com/oauth/access_token")) {
        return new Response(JSON.stringify({ data: [{ access_token: "SHORT_TOKEN", user_id: "111" }] }), { status: 200 });
      }
      if (url.includes("graph.instagram.com/access_token")) {
        return new Response(JSON.stringify({ access_token: "LONG_TOKEN", token_type: "bearer", expires_in: 5183944 }), { status: 200 });
      }
      if (url.includes("/me")) {
        return new Response(`{"user_id": ${bigId}, "username": "zensely", "name": "Zensely", "followers_count": 12}`, { status: 200 });
      }
      return new Response("missing", { status: 404 });
    };
    try {
      const result = await finishConnect({
        platform: "instagram",
        userId: "user-1",
        redirectUri: "http://localhost:3000/api/channels/instagram/callback",
        urlState: authUrl.searchParams.get("state"),
        cookieState: started.cookie,
        code: "auth-code#_",
        providerError: null,
        now,
      });
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.equal(result.credential.accessToken, "LONG_TOKEN");
      assert.equal(result.profile.externalId, bigId);
      assert.equal(result.profile.username, "zensely");
      assert.equal(JSON.stringify(result).includes("SHORT_TOKEN"), false);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("does not echo an unknown error code", () => {
    const message = channelErrorMessage("access_token=SUPER");
    assert.equal(message?.includes("SUPER"), false);
    assert.equal(channelErrorMessage("access_denied"), "The connection was cancelled before it finished.");
  });

  it("reports needs-setup coverage and hides token columns from the page query", () => {
    assert.equal(everyChannelHasSetupNote(), true);
    assert.equal(CONNECTION_PUBLIC_COLUMNS.includes("access_token"), false);
    assert.equal(CONNECTION_PUBLIC_COLUMNS.includes("external_id"), false);
  });
});

describe("providers that need PKCE", () => {
  it("keeps the X code verifier in the cookie, not the URL", () => {
    setEnv({
      X_CLIENT_ID: "x-client",
      X_CLIENT_SECRET: "x-secret",
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    const now = Date.now();
    const started = beginConnect({
      platform: "x",
      userId: "user-1",
      redirectUri: "http://localhost:3000/api/channels/x/callback",
      now,
      reconnect: false,
    });
    assert.ok(!("error" in started));
    const url = new URL(started.authorizationUrl);
    const cookie = openState(started.cookie, stateSigningKey(KEY), now);
    const urlState = openState(url.searchParams.get("state") ?? "", stateSigningKey(KEY), now);
    assert.ok(cookie?.c);
    assert.equal(urlState?.c, undefined);
    assert.equal(createHash("sha256").update(cookie.c).digest("base64url"), url.searchParams.get("code_challenge"));
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  });
});

describe("refresh decisions", () => {
  const now = Date.now();

  it("skips a fresh Instagram token and refreshes one inside the last week", () => {
    assert.equal(
      refreshDecision({ now, expiresAt: now + 30 * DAY, refreshedAt: now - DAY, longLived: true, minRefreshAgeMs: DAY }),
      "skip",
    );
    assert.equal(
      refreshDecision({ now, expiresAt: now + 3 * DAY, refreshedAt: now - 50 * DAY, longLived: true, minRefreshAgeMs: DAY }),
      "refresh",
    );
    assert.equal(
      refreshDecision({ now, expiresAt: now + 3 * DAY, refreshedAt: now - 60 * 60 * 1000, longLived: true, minRefreshAgeMs: DAY }),
      "skip",
    );
  });

  it("refreshes a short-lived token only near expiry", () => {
    assert.equal(refreshDecision({ now, expiresAt: now + 30 * 60 * 1000, refreshedAt: now - 30 * 60 * 1000, longLived: false }), "skip");
    assert.equal(refreshDecision({ now, expiresAt: now + 60 * 1000, refreshedAt: now - 50 * 60 * 1000, longLived: false }), "refresh");
  });
});

describe("json ids", () => {
  it("preserves a user id that is larger than a JavaScript number", () => {
    const parsed = parseJsonPreservingIds(`{"user_id": 17841405893187218123, "username": "zensely"}`, ["user_id", "id"]);
    assert.equal((parsed as { user_id: string }).user_id, "17841405893187218123");
  });
});

describe("unconfigured providers", () => {
  it("does not build an authorization URL when Instagram is not configured", () => {
    setEnv({
      INSTAGRAM_APP_ID: undefined,
      INSTAGRAM_APP_SECRET: undefined,
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    const result = beginConnect({
      platform: "instagram",
      userId: "user-1",
      redirectUri: "http://localhost:3000/api/channels/instagram/callback",
      now: Date.now(),
      reconnect: false,
    });
    assert.deepEqual(result, { error: "not_configured" });
    assert.equal(channelReadiness("instagram").ready, false);
    assert.match(channelReadiness("instagram").note, /INSTAGRAM_APP_ID/);
    assert.equal(channelReadiness("facebook").ready, false);
    setEnv({
      INSTAGRAM_APP_ID: "123",
      INSTAGRAM_APP_SECRET: "secret",
      CHANNEL_TOKEN_ENCRYPTION_KEY: KEY_B64,
      SUPABASE_SECRET_KEY: "service-key",
    });
    assert.equal(channelReadiness("instagram").ready, true);
    assert.equal(channelReadiness("threads").ready, false);
  });
});
