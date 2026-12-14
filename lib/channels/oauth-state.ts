import { createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "./token-crypto";

export const OAUTH_COOKIE = "zensely_channel_oauth";
const STATE_TTL_MS = 10 * 60 * 1000;

type StatePayload = {
  n: string;
  u: string;
  p: string;
  e: number;
  /** PKCE verifier. Present only in the httpOnly cookie, never in the URL state. */
  c?: string;
};

export function createPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function sealState(payload: StatePayload, key: Buffer): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function openState(token: string, key: Buffer, now: number): StatePayload | null {
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    const payload = parsed as StatePayload;
    if (typeof payload.n !== "string" || typeof payload.u !== "string" || typeof payload.p !== "string") return null;
    if (typeof payload.e !== "number" || payload.e <= now) return null;
    if (payload.c !== undefined && typeof payload.c !== "string") return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * SameSite=Lax is required. The provider sends the browser back with a
 * top-level GET, and Strict would drop the cookie on that cross-site redirect.
 */
export function oauthCookieOptions(protocol: string) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: protocol === "https:",
    path: "/",
    maxAge: STATE_TTL_MS / 1000,
  };
}

export function issueState(input: {
  userId: string;
  platform: string;
  now: number;
  signingKey: Buffer;
  codeVerifier?: string;
}): { urlState: string; cookie: string } {
  const nonce = randomBytes(16).toString("base64url");
  const exp = input.now + STATE_TTL_MS;
  const base = { n: nonce, u: input.userId, p: input.platform, e: exp };
  return {
    urlState: sealState(base, input.signingKey),
    cookie: sealState(input.codeVerifier ? { ...base, c: input.codeVerifier } : base, input.signingKey),
  };
}

export function matchState(input: {
  urlState: string;
  cookieState: string;
  signingKey: Buffer;
  userId: string;
  platform: string;
  now: number;
  pkce: boolean;
}): { ok: true; codeVerifier?: string } | { ok: false } {
  const fromUrl = openState(input.urlState, input.signingKey, input.now);
  const fromCookie = openState(input.cookieState, input.signingKey, input.now);
  if (!fromUrl || !fromCookie) return { ok: false };
  if (!safeEqual(fromUrl.n, fromCookie.n)) return { ok: false };
  if (!safeEqual(fromUrl.u, input.userId) || !safeEqual(fromCookie.u, input.userId)) return { ok: false };
  if (!safeEqual(fromUrl.p, input.platform) || !safeEqual(fromCookie.p, input.platform)) return { ok: false };
  if (input.pkce) {
    if (!fromCookie.c) return { ok: false };
    return { ok: true, codeVerifier: fromCookie.c };
  }
  return { ok: true };
}
