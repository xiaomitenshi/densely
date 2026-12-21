import type { StoredCredential } from "@/lib/channels/oauth-types";

export type PublishInput = { caption: string; image: Buffer; mime: "image/png" };
export type PublishResult = { ok: true; url: string } | { ok: false; error: string };
export type PublishTarget = { id: string; label: string; handle: string; connectionId: string; version: string; captionLimit: number };
export type Publisher = {
  id: string;
  label: string;
  captionLimit: number;
  publish: (input: PublishInput, credential: StoredCredential) => Promise<PublishResult>;
};

export const IMAGE_LIMIT = 2 * 1024 * 1024;
