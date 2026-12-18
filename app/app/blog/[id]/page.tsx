import { Loader } from "@/components/brand/loader";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadBlogPost } from "@/lib/blog-post";
import { DeletePost } from "../delete-post";
import { Illustrations } from "./illustrations";

/** A generated post, shown as the branded page it would be on the business's site. */
export default function BlogPostPage({ params }: PageProps<"/app/blog/[id]">) {
  return (
    <>
      <Suspense
        fallback={
          <>
            <Breadcrumb />
            <PostFrame>
              <div className="flex h-[80vh] items-center justify-center">
                <Loader label="Loading post" className="text-[14px] text-foreground" />
              </div>
            </PostFrame>
          </>
        }>
        {params.then(({ id }) => (
          <Post id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function Post({ id }: { id: string }) {
  const loaded = await loadBlogPost(id);
  if (!loaded) notFound();
  const { post, content, kit, website, slug, html, images } = loaded;
  const host = website ? new URL(website).hostname.replace(/^www\./, "") : "your-site.com";

  return (
    <>
      <Breadcrumb post={{ id: post.id, title: content.title }} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{content.title}</h1>
          <p className="mt-1 text-sm text-muted">
            Topic: {post.topic}
            {post.model && ` · ${post.model}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/app/blog/${post.id}/edit`} className="btn btn-secondary h-9 px-3 text-sm">
            Edit
          </Link>
          {/* Route handler download; a plain link so it isn't prefetched. */}
          <a href={`/app/blog/${post.id}/download`} className="btn btn-primary h-9 px-3 text-sm">
            Download HTML
          </a>
          <DeletePost id={post.id} title={content.title} />
        </div>
      </header>

      <p className="flex items-start gap-3 border border-line bg-background px-4 py-3 text-sm">
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
        <span>
          {kit ? "Styled with your brand kit: colors, fonts and corners." : "No brand kit yet, so this page uses neutral styles."}{" "}
          <span className="text-muted">
            The name and logo at the top come from{" "}
            <Link href="/app/brand" className="text-foreground underline underline-offset-4">
              your brand settings
            </Link>
            .
          </span>
        </span>
      </p>

      <Illustrations
        key={`${post.id}-${post.images_status}-${post.illustration_style}-${post.illustration_count}`}
        postId={post.id}
        status={post.images_status}
        error={images.error}
        style={post.illustration_style}
        count={post.illustration_count}
        drawn={(images.hero ? 1 : 0) + Object.keys(images.sections ?? {}).length}
      />

      {/* Browser-style frame around the standalone page. The page is isolated
          in a sandboxed iframe (no scripts) so the site's styles can't leak. */}
      <PostFrame address={`${host}/blog/${slug}`}>
        <iframe
          title={`Preview: ${content.title}`}
          srcDoc={html}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          className="h-[80vh] w-full bg-white"
        />
      </PostFrame>
    </>
  );
}

/** Blog › Post title; both link (the post is the current page). */
function Breadcrumb({ post }: { post?: { id: string; title: string } }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
      <ol className="flex min-w-0 items-center gap-2 text-muted">
        <li className="shrink-0">
          <Link href="/app/blog" className="hover:text-foreground hover:underline hover:underline-offset-4">
            Blog
          </Link>
        </li>
        {post && (
          <>
            <li aria-hidden="true" className="shrink-0">
              <svg viewBox="0 0 16 16" className="size-3.5">
                <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </li>
            <li className="min-w-0">
              <Link href={`/app/blog/${post.id}`} aria-current="page" className="block truncate text-foreground hover:underline hover:underline-offset-4">
                {post.title}
              </Link>
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

/** Browser-style frame around the post page (also its loading state). */
function PostFrame({ address, children }: { address?: string; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col border border-line bg-background shadow-block">
      <div className="flex h-10 items-center gap-3 border-b border-line px-3" aria-hidden="true">
        <span className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
        </span>
        <span className="min-w-0 flex-1 truncate border border-line bg-surface px-3 py-1 text-xs text-muted">{address ?? "\u00a0"}</span>
      </div>
      {children}
    </figure>
  );
}
