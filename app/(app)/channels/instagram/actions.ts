"use server";

import { refresh } from "next/cache";
import { callInstagram } from "@/lib/instagram";

/** Re-reads the profile and posts (the page re-syncs when it re-renders). */
export async function refreshInstagram() {
  refresh();
}

/** Removes the connection and its stored token. */
export async function disconnectInstagram() {
  await callInstagram({ action: "disconnect" });
  refresh();
}
