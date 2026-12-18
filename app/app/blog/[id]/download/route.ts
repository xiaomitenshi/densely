import { loadBlogPost } from "@/lib/blog-post";

/** The post as a standalone, branded HTML file. */
export async function GET(_: Request, { params }: RouteContext<"/app/blog/[id]/download">) {
  const { id } = await params;
  const loaded = await loadBlogPost(id);
  if (!loaded) return new Response("Not found", { status: 404 });
  return new Response(loaded.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${loaded.slug}.html"`,
      "Cache-Control": "private, no-store",
    },
  });
}
