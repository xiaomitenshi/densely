import { type NextRequest, NextResponse } from "next/server";
import { callInstagram, instagramRedirectUri, OAUTH_STATE_COOKIE } from "@/lib/instagram";

/**
 * Instagram redirects here after consent with ?code&state (or ?error). The
 * state must match the cookie set by /channels/instagram/connect; the code is
 * then exchanged by the `instagram` Edge Function, which saves the account.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const saved = request.cookies.get(OAUTH_STATE_COOKIE)?.value;

  const back = (status: string) => {
    const response = NextResponse.redirect(new URL(`/channels?instagram=${status}`, request.nextUrl.origin));
    response.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/channels/instagram", maxAge: 0 });
    return response;
  };

  if (params.get("error")) return back(params.get("error") === "access_denied" ? "denied" : "error");
  const code = params.get("code");
  if (!saved || params.get("state") !== saved) return back("expired");
  if (!code) return back("error");

  const result = await callInstagram<{ username: string }>({
    action: "connect",
    code,
    redirect_uri: instagramRedirectUri(request.nextUrl.origin),
  });
  if (result.ok) return back("connected");
  return back(result.error === "not_configured" ? "not_configured" : "error");
}
