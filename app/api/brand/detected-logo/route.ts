import { getBusiness } from "@/lib/business";
import { parseBrandKit } from "@/lib/brand-kit";
import { fetchPublicImage } from "@/lib/safe-image-fetch";

/**
 * The signed-in user's website logo (from their brand kit), served from our
 * own origin so the browser can edit it (background removal needs readable
 * pixels, and most sites don't send CORS headers). It takes no URL: it only
 * ever fetches the logo already in the user's kit, through the SSRF guard.
 */
export async function GET() {
  const business = await getBusiness();
  const src = business ? parseBrandKit(business.brand_kit)?.logo : null;
  if (!src) return new Response("No website logo", { status: 404 });

  const image = await fetchPublicImage(src);
  if (!image.ok) return new Response("The website logo couldn't be loaded", { status: image.status });

  return new Response(image.bytes as BodyInit, {
    headers: {
      "content-type": image.type,
      "cache-control": "private, max-age=300",
      // Never run anything inside it (an SVG could carry script) on our origin.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
}
