import { Loader, PanelSkeleton } from "@/components/brand/loader";
import Link from "next/link";
import { brandArtSvg } from "@/lib/blog";
import type { BrandKit } from "@/lib/brand-kit";
import { DeletePost } from "./delete-post";
import { GenerateForm } from "./generate-form";

export type Post = {
  id: string;
  title: string;
  description: string;
  topic: string;
  createdAt: Date;
  minutes: number | null;
  status: string;
  hero: string | null;
};

const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

/** The library layout, from plain data. */
export function BlogView({ posts, kit, configured }: { posts: Post[]; kit: BrandKit | null; configured: boolean }) {
  const [latest, ...rest] = posts;
  const months = new Map<string, Post[]>();
  for (const p of rest) {
    const key = month.format(p.createdAt);
    months.set(key, [...(months.get(key) ?? []), p]);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {/* Composer: first on mobile, a sticky side panel on desktop. */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:order-2" aria-label="Write a post">
        <GenerateForm configured={configured} hasKit={kit !== null} />
        <ol className="hidden flex-col border border-line bg-background text-sm lg:flex">
          {[
            ["Written", "in your brand voice, from your business profile."],
            ["Illustrated", "in your brand colors, about a minute after writing."],
            ["Ready to publish", "as a standalone HTML page you can download."],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-3 border-b border-line px-4 py-3 last:border-b-0">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-[11px] text-muted">{i + 1}</span>
              <span>
                <span className="font-medium">{title}</span> <span className="text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </aside>

      <div className="flex min-w-0 flex-col gap-8 lg:order-1">
        {!latest ? (
          <div className="flex flex-col items-center gap-3 border border-dashed border-line bg-background px-6 py-16 text-center">
            <span className="size-3 rounded-full bg-blush" aria-hidden="true" />
            <p className="font-semibold tracking-tight">No posts yet</p>
            <p className="max-w-sm text-sm text-muted">Pick a topic and your first post appears here, ready to preview and download.</p>
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-3" aria-labelledby="latest">
              <SectionTitle id="latest" note={`${posts.length} ${posts.length === 1 ? "post" : "posts"}`}>
                Latest
              </SectionTitle>
              <WithDelete post={latest}>
                <FeaturedCard post={latest} kit={kit} />
              </WithDelete>
            </section>

            {[...months].map(([label, items]) => (
              <section key={label} className="flex flex-col gap-3" aria-label={label}>
                <SectionTitle note={String(items.length)}>{label}</SectionTitle>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {items.map((p) => (
                    <li key={p.id}>
                      <WithDelete post={p}>
                        <PostCard post={p} kit={kit} />
                      </WithDelete>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ id, note, children }: { id?: string; note: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-baseline gap-2 border-b border-line pb-2 text-sm font-semibold tracking-tight">
      {children}
      <span className="ml-auto text-xs font-normal text-muted">{note}</span>
    </h2>
  );
}

/** Hero image, or the brand-colored pattern the page itself falls back to. */
function Cover({ post, kit, className }: { post: Post; kit: BrandKit | null; className: string }) {
  if (post.hero) {
    // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage public URL
    return <img src={post.hero} alt="" loading="lazy" className={`${className} object-cover`} />;
  }
  // Built by our own code from validated hex colors; no user text inside.
  return (
    <span
      aria-hidden="true"
      className={`${className} block overflow-hidden [&>svg]:size-full`}
      dangerouslySetInnerHTML={{ __html: brandArtSvg(post.title, kit) }}
    />
  );
}

function Meta({ post }: { post: Post }) {
  const drawing = post.status === "pending" || post.status === "working";
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <time dateTime={post.createdAt.toISOString()}>{day.format(post.createdAt)}</time>
      {post.minutes && (
        <>
          <span aria-hidden="true">·</span>
          <span>{post.minutes} min read</span>
        </>
      )}
      {drawing && (
        <span className="inline-flex items-center gap-1.5 border border-line px-1.5 py-0.5">
          <Loader className="text-[6px] text-foreground" />
          Illustrating
        </span>
      )}
    </span>
  );
}

/** Card plus its delete control, kept outside the link so it isn't nested in it. */
function WithDelete({ post, children }: { post: Post; children: React.ReactNode }) {
  return (
    <div className="relative h-full">
      {children}
      <div className="absolute top-2 right-2">
        <DeletePost id={post.id} title={post.title} compact />
      </div>
    </div>
  );
}

const titleHover = "group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4";

function FeaturedCard({ post, kit }: { post: Post; kit: BrandKit | null }) {
  return (
    <Link
      href={`/app/blog/${post.id}`}
      className="group grid border border-line bg-background shadow-block-sm md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Cover
        post={post}
        kit={kit}
        className="aspect-video w-full border-b border-line md:aspect-auto md:h-full md:min-h-64 md:border-r md:border-b-0"
      />
      <span className="flex flex-col gap-3 p-6">
        <Meta post={post} />
        <span className={`text-xl font-semibold tracking-tight ${titleHover}`}>{post.title}</span>
        <span className="line-clamp-4 text-sm text-muted">{post.description}</span>
        <span className="mt-auto truncate pt-2 text-xs text-muted">Topic: {post.topic}</span>
      </span>
    </Link>
  );
}

function PostCard({ post, kit }: { post: Post; kit: BrandKit | null }) {
  return (
    <Link href={`/app/blog/${post.id}`} className="group flex h-full flex-col border border-line bg-background">
      <Cover post={post} kit={kit} className="aspect-video w-full border-b border-line" />
      <span className="flex flex-1 flex-col gap-2 p-4">
        <Meta post={post} />
        <span className={`line-clamp-2 font-semibold tracking-tight ${titleHover}`}>{post.title}</span>
        <span className="line-clamp-2 text-sm text-muted">{post.description}</span>
      </span>
    </Link>
  );
}

export function BlogSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="lg:order-2">
        <PanelSkeleton title="New post" className="h-80" />
      </div>
      <div className="flex flex-col gap-6 lg:order-1">
        <section className="flex flex-col gap-3">
          <SectionTitle id="latest-loading" note="">
            Latest
          </SectionTitle>
          <PanelSkeleton className="h-72" label="Loading posts" />
        </section>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PanelSkeleton className="h-56" />
          <PanelSkeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}
