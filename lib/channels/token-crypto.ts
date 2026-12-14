import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { StoredCredential } from "./oauth-types";

/** 32-byte key from CHANNEL_TOKEN_ENCRYPTION_KEY (standard base64). */
export function encryptionKey(): Buffer | null {
  const raw = process.env.CHANNEL_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) return null;
  return key;
}

/** Domain-separated HMAC key so the AES key is not reused as a MAC key. */
export function stateSigningKey(master: Buffer): Buffer {
  return createHmac("sha256", master).update("zensely.oauth-state.v1").digest();
}

export function hasServiceRoleKey(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

/** True when the server can sign state and store credentials. */
export function channelServerReady(): boolean {
  return encryptionKey() !== null && hasServiceRoleKey();
}

/** v1.<iv>.<ciphertext>.<tag>, each piece base64url. */
export function encryptSecret(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), ciphertext.toString("base64url"), tag.toString("base64url")].join(".");
}

export function decryptSecret(payload: string, key: Buffer): string {
  const [version, ivPart, cipherPart, tagPart] = payload.split(".");
  if (version !== "v1" || !ivPart || !cipherPart || !tagPart || payload.split(".").length !== 4) {
    throw new Error("bad ciphertext");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(cipherPart, "base64url")), decipher.final()]).toString("utf8");
}

export function sealCredential(credential: StoredCredential, key: Buffer): string {
  return encryptSecret(JSON.stringify(credential), key);
}

export function openCredential(payload: string, key: Buffer): StoredCredential {
  const parsed: unknown = JSON.parse(decryptSecret(payload, key));
  if (!parsed || typeof parsed !== "object") throw new Error("bad credential");
  const accessToken = "accessToken" in parsed ? parsed.accessToken : undefined;
  const refreshToken = "refreshToken" in parsed ? parsed.refreshToken : undefined;
  if (typeof accessToken !== "string" || accessToken.length === 0) throw new Error("bad credential");
  if (refreshToken !== undefined && typeof refreshToken !== "string") throw new Error("bad credential");
  return refreshToken ? { accessToken, refreshToken } : { accessToken };
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
