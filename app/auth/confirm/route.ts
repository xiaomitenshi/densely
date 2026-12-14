import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/redirect";
import { supabasePublicEnv, warnMissingSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Relative Location so the browser stays on the host it used.
 * `request.nextUrl` is the internal origin (often localhost) even when the
 * request arrived on another host, such as 127.0.0.1.
 */
function redirectTo(path: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path },
  });
}

// Target of the links in Supabase auth emails (signup confirmation, magic link, etc.).
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (!supabasePublicEnv()) {
    warnMissingSupabaseEnv();
    return redirectTo("/auth/error");
  }

  const supabase = await createClient();
  const { error } = token_hash && type
    ? await supabase.auth.verifyOtp({ type, token_hash })
    : code
      ? await supabase.auth.exchangeCodeForSession(code)
      : { error: new Error("Missing token") };

  return redirectTo(error ? "/auth/error" : next);
}
