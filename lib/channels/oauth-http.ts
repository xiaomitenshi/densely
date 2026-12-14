import { OAuthFailure, type AccountProfile } from "./oauth-types";

/** Quote large integer ids before JSON.parse so they survive as strings. */
export function parseJsonPreservingIds(text: string, keys: string[]): unknown {
  const pattern = new RegExp(`"(${keys.join("|")})"\\s*:\\s*(-?\\d+)`, "g");
  const quoted = text.replace(pattern, '"$1":"$2"');
  return JSON.parse(quoted);
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function readString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

export function expiresAtFromSeconds(seconds: number | null, now = Date.now()): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(now + seconds * 1000).toISOString();
}

export function stripCode(code: string | null): string {
  if (!code) return "";
  return code.replace(/#_$/, "").trim();
}

export function formBody(fields: Record<string, string>): URLSearchParams {
  return new URLSearchParams(fields);
}

export async function sendForJson(url: string, init: RequestInit, idKeys: string[] = ["user_id", "id"]): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    const text = await response.text();
    if (!response.ok || !text) return null;
    return parseJsonPreservingIds(text, idKeys);
  } catch {
    return null;
  }
}

/** Instagram sometimes wraps the payload in `data: [...]` and sometimes does not. */
export function unwrapData(body: unknown): Record<string, unknown> | null {
  const record = asRecord(body);
  if (!record) return null;
  if (Array.isArray(record.data)) {
    const first = asRecord(record.data[0]);
    if (first) return first;
  }
  return record;
}

export function basicAuthorization(id: string, secret: string): string {
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

export function clientCredentials(idEnv: string, secretEnv: string): { id: string; secret: string } | null {
  const id = process.env[idEnv]?.trim();
  const secret = process.env[secretEnv]?.trim();
  if (!id || !secret) return null;
  return { id, secret };
}

function countOrNull(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.trunc(value));
}

/** Trim profile fields to the column checks. Throws when the id or username is missing. */
export function accountProfile(input: {
  externalId: string | null;
  username: string | null;
  name?: string | null;
  accountType?: string | null;
  avatarUrl?: string | null;
  followersCount?: number | null;
  followsCount?: number | null;
  mediaCount?: number | null;
}): AccountProfile {
  const externalId = (input.externalId ?? "").trim().slice(0, 255);
  const username = (input.username ?? "").trim().slice(0, 64);
  if (!externalId || !username) throw new OAuthFailure("profile");
  const avatar = input.avatarUrl?.trim() ?? "";
  return {
    externalId,
    username,
    name: input.name?.trim().slice(0, 200) || null,
    accountType: input.accountType?.trim().slice(0, 40) || null,
    avatarUrl: avatar.length > 0 && avatar.length <= 2048 ? avatar : null,
    followersCount: countOrNull(input.followersCount),
    followsCount: countOrNull(input.followsCount),
    mediaCount: countOrNull(input.mediaCount),
  };
}
