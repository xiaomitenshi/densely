import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { refreshStoredCredential } from "@/lib/channels/refresh";
import { encryptionKey, openCredential } from "@/lib/channels/token-crypto";
import type { Publisher, PublishInput, PublishResult, PublishTarget } from "./types";
import { xPublisher } from "./x";

const publishers = new Map<string, Publisher>([xPublisher].map(p => [p.id, p]));

export async function getPublishTargets(): Promise<{ targets: PublishTarget[]; error: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("channel_connections").select("id, platform, username, connected_at");
  const targets = (data ?? []).flatMap(row => {
    const adapter = publishers.get(row.platform);
    return adapter ? [{ id: adapter.id, label: adapter.label, handle: row.username, connectionId: row.id, version: row.connected_at, captionLimit: adapter.captionLimit }] : [];
  });
  return { targets, error: Boolean(error) };
}

export async function publishToChannel(userId: string, platform: string, connectionId: string, version: string, input: PublishInput): Promise<PublishResult> {
  const failed = (error: string) => ({ ok: false as const, error });
  const adapter = publishers.get(platform);
  if (!adapter) return failed("This platform doesn't support image posts here yet.");
  if (!input.caption || Array.from(input.caption).length > adapter.captionLimit) {
    return failed(`Use a caption of up to ${adapter.captionLimit} characters for ${adapter.label}.`);
  }
  const key = encryptionKey();
  const admin = createAdminClient();
  if (!key || !admin) return failed("Publishing isn't configured on the server.");
  const getConnection = () => admin.from("channel_connections").select("id, external_id, connected_at")
    .eq("owner_id", userId).eq("platform", platform).eq("id", connectionId).maybeSingle();
  const { data: before } = await getConnection();
  if (!before || before.connected_at !== version) return failed("That account isn't connected. Reopen Audience after connecting it.");
  const refreshed = await refreshStoredCredential(userId, platform);
  if (!refreshed.ok) return failed(`Reconnect ${adapter.label} in Channels before posting.`);
  const { data: token } = await admin.from("channel_tokens").select("access_token")
    .eq("connection_id", before.id).maybeSingle();
  const { data: after } = await getConnection();
  if (!token || !after || after.external_id !== before.external_id || after.connected_at !== before.connected_at) {
    return failed("The connected account changed. Reopen Audience and review your destination.");
  }
  let credential: ReturnType<typeof openCredential>;
  try {
    credential = openCredential(token.access_token, key);
  } catch {
    return failed(`Reconnect ${adapter.label} in Channels before posting.`);
  }
  return adapter.publish(input, credential);
}
