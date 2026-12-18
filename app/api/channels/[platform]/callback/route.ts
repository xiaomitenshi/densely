import { NextResponse, type NextRequest } from "next/server";
import { saveConnection } from "@/lib/channels/connections";
import { finishConnect, oauthRedirectUri } from "@/lib/channels/oauth-flow";
import { OAUTH_COOKIE, oauthCookieOptions } from "@/lib/channels/oauth-state";
import { createClient } from "@/lib/supabase/server";

function channelsUrl(request: NextRequest, query: Record<string, string>) {
  const url = request.nextUrl.clone();
  url.pathname = "/app/channels";
  url.search = "";
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return url;
}

function clearState(response: NextResponse, request: NextRequest) {
  response.cookies.set(OAUTH_COOKIE, "", { ...oauthCookieOptions(request.nextUrl.protocol), maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest, context: { params: Promise<{ platform: string }> }) {
  const { platform } = await context.params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    return clearState(NextResponse.redirect(new URL("/login", request.url)), request);
  }

  const params = request.nextUrl.searchParams;
  const result = await finishConnect({
    platform,
    userId,
    redirectUri: oauthRedirectUri(request.nextUrl.origin, platform),
    urlState: params.get("state"),
    cookieState: request.cookies.get(OAUTH_COOKIE)?.value ?? null,
    code: params.get("code"),
    providerError: params.get("error"),
    now: Date.now(),
  });

  if (!result.ok) {
    return clearState(NextResponse.redirect(channelsUrl(request, { error: result.error })), request);
  }

  const saved = await saveConnection(userId, platform, result.profile, result.credential, result.expiresAt);
  if ("error" in saved) {
    return clearState(NextResponse.redirect(channelsUrl(request, { error: saved.error })), request);
  }
  return clearState(NextResponse.redirect(channelsUrl(request, { connected: platform })), request);
}
