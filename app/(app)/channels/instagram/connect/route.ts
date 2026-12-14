import { type NextRequest, NextResponse } from "next/server";
import { callInstagram, instagramRedirectUri, OAUTH_STATE_COOKIE } from "@/lib/instagram";

/**
 * Starts "Connect Instagram": stores a one-time state in a short-lived
 * httpOnly cookie (CSRF check for the callback) and sends the user to
 * Instagram's consent screen.
 */
export async function GET(request: NextRequest) {
  const redirectUri = instagramRedirectUri(request.nextUrl.origin);
  const state = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const result = await callInstagram<{ url: string }>({ action: "authorize", redirect_uri: redirectUri, state });
  if (!result.ok) {
    const status = result.error === "not_configured" ? "not_configured" : "error";
    return NextResponse.redirect(new URL(`/channels?instagram=${status}`, request.nextUrl.origin));
  }
  const response = NextResponse.redirect(result.url);
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: redirectUri.startsWith("https:"),
    sameSite: "lax", // sent on Instagram's top-level redirect back
    path: "/channels/instagram",
    maxAge: 600,
  });
  return response;
}
