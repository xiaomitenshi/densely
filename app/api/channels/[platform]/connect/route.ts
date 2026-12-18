import { NextResponse, type NextRequest } from "next/server";
import { getBusiness } from "@/lib/business";
import { beginConnect, oauthRedirectUri } from "@/lib/channels/oauth-flow";
import { OAUTH_COOKIE, oauthCookieOptions } from "@/lib/channels/oauth-state";
import { createClient } from "@/lib/supabase/server";

function channelsUrl(request: NextRequest, error: string) {
  const url = request.nextUrl.clone();
  url.pathname = "/app/channels";
  url.search = "";
  url.searchParams.set("error", error);
  return url;
}

export async function GET(request: NextRequest, context: { params: Promise<{ platform: string }> }) {
  const { platform } = await context.params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.redirect(new URL("/login", request.url));

  const business = await getBusiness();
  if (!business) return NextResponse.redirect(new URL("/app", request.url));

  const result = beginConnect({
    platform,
    userId,
    redirectUri: oauthRedirectUri(request.nextUrl.origin, platform),
    now: Date.now(),
    reconnect: request.nextUrl.searchParams.get("reconnect") === "1",
  });
  if ("error" in result) return NextResponse.redirect(channelsUrl(request, result.error));

  const response = NextResponse.redirect(result.authorizationUrl);
  response.cookies.set(OAUTH_COOKIE, result.cookie, oauthCookieOptions(request.nextUrl.protocol));
  return response;
}
