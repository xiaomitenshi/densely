import { NextResponse, type NextRequest } from "next/server";
import { searchGoogleFonts } from "@/lib/fonts-catalog";

/** Google Fonts search for the /brand font picker (signed-in only, via proxy.ts). */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 60);
  const fonts = await searchGoogleFonts(q);
  if (!fonts) return NextResponse.json({ error: "Google Fonts couldn't be reached." }, { status: 502 });
  return NextResponse.json({ fonts }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
