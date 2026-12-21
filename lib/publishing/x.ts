import type { Publisher } from "./types";

export const xPublisher: Publisher = {
  id: "x",
  label: "X",
  // Conservative across single- and double-weight characters.
  captionLimit: 140,
  async publish({ image, caption }, { accessToken }) {
    const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
    const failed = (error: string) => ({ ok: false as const, error });
    let media: Response;
    try {
      media = await fetch("https://api.x.com/2/media/upload", {
        method: "POST", headers, body: JSON.stringify({
          media: image.toString("base64"), media_category: "tweet_image", media_type: "image/png",
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      return failed("Couldn't upload the image to X. No post was created.");
    }
    if (!media.ok) {
      if (media.status === 401 || media.status === 403) {
        return failed("X denied the image upload. Reconnect X and check whether your developer app has media access.");
      }
      if (media.status === 402 || media.status === 429) return failed("X API credits or rate limits blocked the upload. No post was created.");
      return failed(`X couldn't upload the image (${media.status}). No post was created.`);
    }
    const uploaded = await media.json().catch(() => null);
    const id = uploaded?.data?.id;
    if (typeof id !== "string" || !/^\d+$/.test(id)) return failed("X didn't return a media ID. No post was created.");

    let post: Response;
    try {
      post = await fetch("https://api.x.com/2/tweets", {
        method: "POST", headers,
        body: JSON.stringify({ text: caption, media: { media_ids: [id] } }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      return failed("X didn't confirm the post. Check your X profile before trying again.");
    }
    if (post.status >= 500) return failed("X didn't confirm the post. Check your X profile before trying again.");
    if (!post.ok) return failed(`X rejected the post (${post.status}). Check your app's posting access and API credits.`);
    const posted = await post.json().catch(() => null);
    const postId = posted?.data?.id;
    if (typeof postId !== "string" || !/^\d+$/.test(postId)) {
      return failed("X didn't return a post ID. Check your X profile before trying again.");
    }
    return { ok: true, url: `https://x.com/i/web/status/${postId}` };
  },
};
