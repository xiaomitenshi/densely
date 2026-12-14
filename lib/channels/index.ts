import {
  siBluesky,
  siDiscord,
  siFacebook,
  siInstagram,
  siKakaotalk,
  siLine,
  siMastodon,
  siPinterest,
  siReddit,
  siSinaweibo,
  siSnapchat,
  siTelegram,
  siThreads,
  siTiktok,
  siTumblr,
  siTwitch,
  siWechat,
  siWhatsapp,
  siX,
  siXiaohongshu,
  siYoutube,
  type SimpleIcon,
} from "simple-icons";

/**
 * Social platforms a business can connect. `hosts` match touchpoint URLs (a
 * looser cousin of the platform list in supabase/functions/link-preview);
 * `icon` is the official mark from Simple Icons (CC0); `color` is the brand
 * color the tile is painted with and `ink` the glyph color that reads on it.
 * LinkedIn isn't in Simple Icons (removed at LinkedIn's request), so it falls
 * back to the `mark` monogram until an official asset is added.
 */
export type Channel = {
  id: string;
  name: string;
  icon?: SimpleIcon;
  mark: string; // monogram fallback when there's no icon
  color: string;
  ink: string;
  about: string;
  hosts: string[];
  /** Official sign-up page and the business-account step, for the setup guide. */
  signup?: { url: string; note: string };
};

export type ChannelGroup = { id: string; title: string; channels: Channel[] };

const W = "#ffffff";
const K = "#0b0a10";

export const CHANNEL_GROUPS: ChannelGroup[] = [
  {
    id: "popular",
    title: "Popular platforms",
    channels: [
      { id: "instagram", name: "Instagram", icon: siInstagram, mark: "IG", color: `#${siInstagram.hex}`, ink: W, about: "Posts, Reels and Stories", hosts: ["instagram.com", "instagr.am"], signup: { url: "https://www.instagram.com/accounts/emailsignup/", note: "Then switch to a professional account in Settings." } },
      { id: "x", name: "X", icon: siX, mark: "X", color: `#${siX.hex}`, ink: W, about: "Posts and threads", hosts: ["x.com", "twitter.com"], signup: { url: "https://x.com/i/flow/signup", note: "Handles are up to 15 characters." } },
      { id: "facebook", name: "Facebook", icon: siFacebook, mark: "f", color: `#${siFacebook.hex}`, ink: W, about: "Pages, posts and ads", hosts: ["facebook.com", "fb.com", "fb.me"], signup: { url: "https://www.facebook.com/pages/create", note: "Pages are created from a personal profile." } },
      { id: "tiktok", name: "TikTok", icon: siTiktok, mark: "TT", color: `#${siTiktok.hex}`, ink: W, about: "Short videos and lives", hosts: ["tiktok.com"], signup: { url: "https://www.tiktok.com/signup", note: "Then switch to a business account in Settings." } },
      { id: "youtube", name: "YouTube", icon: siYoutube, mark: "YT", color: `#${siYoutube.hex}`, ink: W, about: "Videos, Shorts and channels", hosts: ["youtube.com", "youtu.be"], signup: { url: "https://www.youtube.com/create_channel", note: "Uses a Google account; pick a brand channel name." } },
      { id: "linkedin", name: "LinkedIn", mark: "in", color: "#0a66c2", ink: W, about: "Company pages and profiles", hosts: ["linkedin.com", "lnkd.in"], signup: { url: "https://www.linkedin.com/company/setup/new/", note: "Company pages are created from a personal profile." } },
    ],
  },
  {
    id: "social",
    title: "Social networks",
    channels: [
      { id: "threads", name: "Threads", icon: siThreads, mark: "@", color: `#${siThreads.hex}`, ink: W, about: "Text posts and replies", hosts: ["threads.net", "threads.com"] },
      { id: "pinterest", name: "Pinterest", icon: siPinterest, mark: "P", color: `#${siPinterest.hex}`, ink: W, about: "Pins and boards", hosts: ["pinterest.com", "pin.it"] },
      { id: "reddit", name: "Reddit", icon: siReddit, mark: "R", color: `#${siReddit.hex}`, ink: W, about: "Communities and posts", hosts: ["reddit.com", "redd.it"] },
      { id: "bluesky", name: "Bluesky", icon: siBluesky, mark: "BS", color: `#${siBluesky.hex}`, ink: W, about: "Posts and feeds", hosts: ["bsky.app"] },
      { id: "mastodon", name: "Mastodon", icon: siMastodon, mark: "M", color: `#${siMastodon.hex}`, ink: W, about: "Posts across the fediverse", hosts: ["mastodon.social", "mastodon.online", "mstdn.social"] },
      { id: "tumblr", name: "Tumblr", icon: siTumblr, mark: "t", color: `#${siTumblr.hex}`, ink: W, about: "Blogs and reblogs", hosts: ["tumblr.com"] },
    ],
  },
  {
    id: "video",
    title: "Video",
    channels: [
      { id: "snapchat", name: "Snapchat", icon: siSnapchat, mark: "SC", color: `#${siSnapchat.hex}`, ink: K, about: "Stories and Spotlight", hosts: ["snapchat.com"] },
      { id: "twitch", name: "Twitch", icon: siTwitch, mark: "Tw", color: `#${siTwitch.hex}`, ink: W, about: "Live streams", hosts: ["twitch.tv"] },
    ],
  },
  {
    id: "messaging",
    title: "Messaging & communities",
    channels: [
      { id: "whatsapp", name: "WhatsApp Business", icon: siWhatsapp, mark: "WA", color: `#${siWhatsapp.hex}`, ink: K, about: "Customer chats and broadcasts", hosts: ["wa.me", "whatsapp.com"] },
      { id: "telegram", name: "Telegram", icon: siTelegram, mark: "TG", color: `#${siTelegram.hex}`, ink: W, about: "Channels and groups", hosts: ["t.me", "telegram.me"] },
      { id: "discord", name: "Discord", icon: siDiscord, mark: "D", color: `#${siDiscord.hex}`, ink: W, about: "Community servers", hosts: ["discord.gg", "discord.com"] },
      { id: "line", name: "LINE", icon: siLine, mark: "L", color: `#${siLine.hex}`, ink: W, about: "Official accounts", hosts: ["line.me", "lin.ee"] },
      { id: "kakaotalk", name: "KakaoTalk", icon: siKakaotalk, mark: "K", color: `#${siKakaotalk.hex}`, ink: K, about: "Channels and messages", hosts: ["pf.kakao.com", "kakao.com"] },
    ],
  },
  {
    id: "china",
    title: "China",
    channels: [
      { id: "wechat", name: "WeChat", icon: siWechat, mark: "WC", color: `#${siWechat.hex}`, ink: W, about: "Official accounts and mini programs", hosts: ["weixin.qq.com", "wechat.com"] },
      { id: "weibo", name: "Weibo", icon: siSinaweibo, mark: "Wb", color: `#${siSinaweibo.hex}`, ink: W, about: "Posts and trending topics", hosts: ["weibo.com", "weibo.cn"] },
      { id: "xiaohongshu", name: "Xiaohongshu (RED)", icon: siXiaohongshu, mark: "RED", color: `#${siXiaohongshu.hex}`, ink: W, about: "Lifestyle notes and shopping", hosts: ["xiaohongshu.com", "xhslink.com"] },
    ],
  },
];

export const ALL_CHANNELS = CHANNEL_GROUPS.flatMap((g) => g.channels);

function channelFor(hostname: string): Channel | undefined {
  const host = hostname.replace(/^(www|m|mobile)\./, "");
  return ALL_CHANNELS.find((c) => c.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
}

/** Best-effort handle from a profile URL ("" when the link has none, e.g. an invite). */
function handleFor(channel: Channel, url: URL): string {
  const parts = url.pathname.split("/").filter(Boolean);
  const at = (s?: string) => (s ? (s.startsWith("@") ? s : `@${s}`) : "");
  switch (channel.id) {
    case "linkedin":
      return ["in", "company", "school", "showcase"].includes(parts[0]) ? at(parts[1]) : "";
    case "youtube":
      return parts[0]?.startsWith("@") ? parts[0] : ["c", "user", "channel"].includes(parts[0]) ? at(parts[1]) : "";
    case "reddit":
      return ["r", "u", "user"].includes(parts[0]) && parts[1] ? `${parts[0] === "user" ? "u" : parts[0]}/${parts[1]}` : "";
    case "tumblr": {
      const sub = url.hostname.replace(/\.tumblr\.com$/, "");
      return sub !== url.hostname && sub !== "www" ? at(sub) : at(parts[0]);
    }
    case "bluesky":
      return parts[0] === "profile" ? at(parts[1]) : "";
    case "snapchat":
      return parts[0] === "add" ? at(parts[1]) : "";
    case "discord":
    case "whatsapp":
      return "";
    default:
      return parts[0] && !["p", "reel", "watch", "status", "share"].includes(parts[0]) ? at(parts[0]) : "";
  }
}

/** Which channels the business's touchpoints point at: channel id → handle. */
export function channelsFromTouchpoints(touchpoints: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const raw of touchpoints) {
    try {
      const url = new URL(raw);
      const channel = channelFor(url.hostname);
      if (channel && !found.get(channel.id)) found.set(channel.id, decodeURIComponent(handleFor(channel, url)));
    } catch {
      // stored touchpoints are already validated URLs; ignore anything odd
    }
  }
  return found;
}

// Link hubs and code hosts aren't social channels here, but they aren't the
// business's own website either.
const NOT_WEBSITES = ["linktr.ee", "github.com", "bsky.app", "threads.com"];

/** The first touchpoint that is the business's own website (not a social profile), if any. */
export function websiteFromTouchpoints(touchpoints: string[]): string | null {
  for (const raw of touchpoints) {
    try {
      const host = new URL(raw).hostname.replace(/^(www|m|mobile)\./, "");
      if (!channelFor(host) && !NOT_WEBSITES.some((h) => host === h || host.endsWith(`.${h}`))) return raw;
    } catch {
      // ignore
    }
  }
  return null;
}
