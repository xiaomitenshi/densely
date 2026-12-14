import { ALL_CHANNELS } from "../index";
import type { OAuthProvider } from "../oauth-types";
import { channelServerReady } from "../token-crypto";
import { instagram } from "./instagram";
import { linkedin } from "./linkedin";
import { threads } from "./threads";
import { tiktok } from "./tiktok";
import { x } from "./x";
import { youtube } from "./youtube";

/**
 * Channels with a real authorization-code connect flow. Anything else in
 * lib/channels.ts is documented in setup-notes.ts and stays on "Needs setup".
 */
export const PROVIDERS: OAuthProvider[] = [instagram, threads, youtube, linkedin, x, tiktok];

const BY_ID = new Map(PROVIDERS.map((provider) => [provider.id, provider]));

export function getProvider(id: string): OAuthProvider | undefined {
  return BY_ID.get(id);
}

/**
 * What the owner still has to create before Connect can work. Implemented
 * providers name their env vars. The rest name the developer app only.
 */
export const SETUP_NOTES: Record<string, string> = {
  instagram: instagram.setupNote,
  threads: threads.setupNote,
  youtube: youtube.setupNote,
  linkedin: linkedin.setupNote,
  x: x.setupNote,
  tiktok: tiktok.setupNote,
  facebook:
    "A Meta app with Facebook Login, plus a Page access token (pages_show_list, pages_manage_posts). A Page picker isn't wired up yet.",
  pinterest: "A Pinterest developer app with OAuth redirect URIs. Trial access is limited until Pinterest approves the app.",
  reddit: "A Reddit web app from reddit.com/prefs/apps (client id and secret) with the identity and submit scopes.",
  bluesky: "An AT Protocol OAuth client, or an app password. Bluesky doesn't use the same redirect flow as the other channels yet.",
  mastodon: "An application registered on the Mastodon instance you use. There isn't one global Mastodon app.",
  tumblr: "A Tumblr app. Tumblr still uses OAuth 1.0a (consumer key and secret), which is a different flow.",
  snapchat: "A Snap Kit or Marketing API app from the Snap developer portal.",
  twitch: "A Twitch developer application (client id and secret) from dev.twitch.tv.",
  whatsapp: "A WhatsApp Business Platform app. It uses a system user token, not this connect button.",
  telegram: "A bot token from BotFather. Telegram channels don't use this OAuth connect flow.",
  discord: "A Discord application. Servers are added with a bot invite, not this connect button.",
  line: "A LINE Login channel (channel id and secret) from the LINE developers console.",
  kakaotalk: "A Kakao developers app with Kakao Login (REST API key).",
  wechat: "A WeChat Official Account (AppID and AppSecret) from the WeChat platform.",
  weibo: "A Weibo open-platform app (App Key and App Secret).",
  xiaohongshu: "A Xiaohongshu open-platform partner app.",
};

export function setupNote(channelId: string): string {
  return SETUP_NOTES[channelId] ?? "This platform needs a developer app before it can be connected.";
}

/** Connect is only offered when the provider is implemented and the server has its secrets. */
export function channelReadiness(channelId: string): { ready: boolean; note: string } {
  const provider = getProvider(channelId);
  if (!provider) return { ready: false, note: setupNote(channelId) };
  if (!provider.configured()) return { ready: false, note: provider.setupNote };
  if (!channelServerReady()) {
    return {
      ready: false,
      note: "Add CHANNEL_TOKEN_ENCRYPTION_KEY and SUPABASE_SECRET_KEY on the server before connecting.",
    };
  }
  return { ready: true, note: "" };
}

/** Every channel id in the directory has a setup note. Used by tests. */
export function everyChannelHasSetupNote(): boolean {
  return ALL_CHANNELS.every((channel) => Boolean(SETUP_NOTES[channel.id]));
}
