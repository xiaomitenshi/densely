import { createClient } from "@/lib/supabase/server";
import { publishToChannel } from "@/lib/publishing";
import { IMAGE_LIMIT } from "@/lib/publishing/types";

const MAX_BODY = Math.ceil(IMAGE_LIMIT / 3) * 4 + 4096;
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")) return fail("Invalid post request.", 403);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return fail("Sign in before posting.", 401);
  const reader = request.body?.getReader();
  if (!reader) return fail("Missing post data.");
  let input: Record<string, unknown>;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > MAX_BODY) {
        await reader.cancel();
        return fail("The PNG is too large.", 413);
      }
      chunks.push(chunk.value);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return fail("Couldn't read the post data.");
  }
  if (!input || typeof input !== "object") return fail("Invalid post data.");
  const { platform, connectionId, version, caption, png } = input;
  if (typeof platform !== "string" || platform.length > 32 || typeof connectionId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(connectionId) || typeof version !== "string" || version.length > 64 || typeof caption !== "string" || typeof png !== "string" ||
      !/^[a-zA-Z0-9+/]+={0,2}$/.test(png)) return fail("Invalid post data.");
  const image = Buffer.from(png, "base64");
  if (image.length < 24 || image.length > IMAGE_LIMIT || !image.subarray(0, 8).equals(PNG) ||
      image.toString("ascii", 12, 16) !== "IHDR" || image.readUInt32BE(16) !== 1200 || image.readUInt32BE(20) !== 1200) {
    return fail("Use the 1200 × 1200 PNG generated in Audience.");
  }
  return Response.json(await publishToChannel(userId, platform, connectionId, version, { caption: caption.trim(), image, mime: "image/png" }));
}
