import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { blocksToText } from "@/lib/blog-text";
import { loadBlogPost } from "@/lib/blog-post";
import { PostEditor } from "./editor";

/** Edit a post's text and what each illustration shows. */
export default function EditPostPage({ params }: PageProps<"/blog/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-[80vh] border border-line bg-background motion-safe:animate-pulse" aria-label="Loading" />}>
      {params.then(({ id }) => (
        <Editor id={id} />
      ))}
    </Suspense>
  );
}

async function Editor({ id }: { id: string }) {
  const loaded = await loadBlogPost(id);
  if (!loaded) notFound();
  const { post, content, images } = loaded;

  return (
    <>
      <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
        <ol className="flex min-w-0 items-center gap-2 text-muted">
          <li className="shrink-0">
            <Link href="/blog" className="hover:text-foreground hover:underline hover:underline-offset-4">
              Blog
            </Link>
          </li>
          <Chevron />
          <li className="min-w-0">
            <Link href={`/blog/${post.id}`} className="block truncate hover:text-foreground hover:underline hover:underline-offset-4">
              {content.title}
            </Link>
          </li>
          <Chevron />
          <li className="shrink-0 text-foreground" aria-current="page">
            Edit
          </li>
        </ol>
      </nav>
      <PostEditor
        id={post.id}
        initial={{
          title: content.title,
          description: content.description,
          hero: content.hero,
          intro: content.intro,
          cta: content.cta,
          sections: content.sections.map((s, i) => ({ origin: i, heading: s.heading, body: blocksToText(s.blocks), illustration: s.illustration })),
        }}
        heroImage={images.hero?.url ?? null}
        sectionImages={Object.fromEntries(Object.entries(images.sections ?? {}).map(([k, v]) => [k, v.url]))}
      />
    </>
  );
}

function Chevron() {
  return (
    <li aria-hidden="true" className="shrink-0">
      <svg viewBox="0 0 16 16" className="size-3.5">
        <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </li>
  );
}
