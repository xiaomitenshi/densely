import { ALL_CHANNELS } from "./index";

const ERRORS: Record<string, string> = {
  access_denied: "The connection was cancelled before it finished.",
  not_configured: "This channel isn't set up on the server yet.",
  invalid_state: "That connection attempt expired or didn't match this session. Try again.",
  missing_code: "The provider didn't return an authorization code.",
  token_exchange: "We couldn't finish signing in with the provider. Try again.",
  profile: "We signed in, but couldn't read the account profile.",
  save_failed: "We couldn't save the connection. Try again.",
  server_not_configured: "The server is missing the key it uses to store connections.",
  migration_required: "This channel needs a database update before it can be saved. Apply the channel connection migration, then try again.",
  unsupported: "That channel can't be connected yet.",
  reconnect_required: "This connection needs to be authorized again.",
};

/** Known callback errors only. Unknown codes get a generic sentence, never the raw query value. */
export function channelErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  return ERRORS[code] ?? "Something went wrong connecting that channel. Try again.";
}

export function channelConnectedMessage(id: string | undefined, connectedPlatforms: ReadonlySet<string>): string | null {
  if (!id || !connectedPlatforms.has(id)) return null;
  const channel = ALL_CHANNELS.find((item) => item.id === id);
  return channel ? `${channel.name} is connected.` : null;
}

export function oneParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
