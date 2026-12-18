import { Loader } from "@/components/brand/loader";
import { Suspense } from "react";
import { disconnectChannel, refreshChannels } from "@/app/app/channels/actions";
import { syncInstagram, type InstagramMedia } from "@/lib/instagram";
import type { Tables } from "@/lib/supabase/database.types";

type Connection = Tables<"channel_connections">;

const num = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const fmt = (n: number | null | undefined) => (typeof n === "number" ? num.format(n) : "—");

/** Avatar is a circle: people and identity. */
function Avatar({ src, name }: { src: string | null; name: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- Instagram CDN URLs are signed and short-lived
    <img src={src} alt="" className="size-12 shrink-0 rounded-full bg-surface object-cover ring-1 ring-line" />
  ) : (
    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-blush text-base font-semibold text-[#0b0a10]" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Connected-account card for /channels: identity, live stats, recent posts, actions. */
export function InstagramAccount({ connection }: { connection: Connection }) {
  return (
    <section className="relative border border-line bg-background shadow-block-sm" aria-label="Instagram account">
      <span className="absolute -top-1.5 -right-1.5 size-3 rounded-full bg-blush" aria-hidden="true" />
      <header className="flex flex-wrap items-center gap-4 border-b border-line p-4">
        <Avatar src={connection.avatar_url} name={connection.username} />
        <div className="min-w-0 flex-1 basis-40">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <a href={`https://www.instagram.com/${connection.username}/`} target="_blank" rel="noreferrer" className="truncate hover:underline">
              @{connection.username}
            </a>
            <span className="border border-line px-1.5 py-0.5 text-[11px] font-medium text-muted">Connected</span>
          </p>
          <p className="truncate text-xs text-muted">
            {[connection.name, connection.account_type && connection.account_type.replace(/_/g, " ").toLowerCase()].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <form action={refreshChannels} className="flex">
            <button className="btn btn-secondary h-8 px-3 text-xs">Refresh</button>
          </form>
          <form action={disconnectChannel} className="flex">
            <input type="hidden" name="platform" value="instagram" />
            <button className="btn btn-secondary h-8 px-3 text-xs">Disconnect</button>
          </form>
        </div>
      </header>
      <Suspense fallback={<LiveSkeleton connection={connection} posts={6} />}>
        <InstagramLive connection={connection} posts={6} />
      </Suspense>
    </section>
  );
}

/**
 * Live numbers and recent posts, read from Instagram on render. Falls back to
 * the last saved profile numbers if Instagram can't be reached.
 */
export async function InstagramLive({ connection, posts }: { connection: Connection; posts: number }) {
  const result = await syncInstagram();
  if (!result.ok) {
    return (
      <>
        <Stats profile={connection} media={[]} />
        <p className="flex items-start gap-3 border-t border-line px-4 py-3 text-sm">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          {result.error === "reconnect" ? (
            <span>
              Instagram access has expired.{" "}
              <a href="/api/channels/instagram/connect?reconnect=1" className="font-medium text-accent underline">
                Reconnect
              </a>
            </span>
          ) : (
            <span className="text-muted">Couldn&apos;t reach Instagram just now. Showing the last saved numbers.</span>
          )}
        </p>
      </>
    );
  }
  return (
    <>
      <Stats profile={result.profile} media={result.media} />
      <RecentPosts media={result.media.slice(0, posts)} />
    </>
  );
}

function Stats({
  profile,
  media,
}: {
  profile: { followers_count: number | null; follows_count: number | null; media_count: number | null };
  media: InstagramMedia[];
}) {
  // Averages over the posts we actually read; hidden when there are none.
  const withLikes = media.filter((m) => m.likes !== null);
  const avgLikes = withLikes.length ? withLikes.reduce((n, m) => n + (m.likes ?? 0), 0) / withLikes.length : null;
  const withComments = media.filter((m) => m.comments !== null);
  const avgComments = withComments.length ? withComments.reduce((n, m) => n + (m.comments ?? 0), 0) / withComments.length : null;
  const stats = [
    { label: "Followers", value: fmt(profile.followers_count) },
    { label: "Following", value: fmt(profile.follows_count) },
    { label: "Posts", value: fmt(profile.media_count) },
    ...(avgLikes !== null ? [{ label: `Avg likes · last ${withLikes.length}`, value: fmt(Math.round(avgLikes)) }] : []),
    ...(avgComments !== null ? [{ label: `Avg comments · last ${withComments.length}`, value: fmt(Math.round(avgComments)) }] : []),
  ];
  return (
    // Two columns on phones (an odd last stat spans the row), then auto-fit:
    // as many columns as there are stats, so no empty cells.
    <dl className="grid grid-cols-2 gap-px bg-line max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
      {stats.map((s) => (
        <div key={s.label} className="flex min-w-0 flex-col gap-1 bg-background px-4 py-3">
          <dt className="truncate text-xs text-muted">{s.label}</dt>
          <dd className="text-lg font-semibold tracking-tight tabular-nums">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function RecentPosts({ media }: { media: InstagramMedia[] }) {
  if (media.length === 0) {
    return <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">No posts yet.</p>;
  }
  return (
    <ul className="grid grid-cols-3 gap-px border-t border-line bg-line sm:grid-cols-6" aria-label="Recent posts">
      {media.map((m) => (
        <li key={m.id} className="relative aspect-square bg-surface">
          <a href={m.permalink ?? undefined} target="_blank" rel="noreferrer" className="group block size-full" title={m.caption ?? undefined}>
            {m.image && (
              // eslint-disable-next-line @next/next/no-img-element -- Instagram CDN URLs are signed and short-lived
              <img src={m.image} alt={m.caption?.slice(0, 120) ?? "Instagram post"} className="size-full object-cover" loading="lazy" />
            )}
            <span className="absolute inset-x-0 bottom-0 flex gap-2 bg-[#0b0a10]/75 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              {m.likes !== null && <span>♥ {fmt(m.likes)}</span>}
              {m.comments !== null && <span>● {fmt(m.comments)}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function LiveSkeleton({ connection, posts }: { connection: Connection; posts: number }) {
  return (
    <div aria-busy="true" className="relative">
      <span className="absolute top-3 right-4 z-10">
        <Loader label="Loading Instagram" className="text-[8px] text-foreground" />
      </span>
      <Stats profile={connection} media={[]} />
      <div className="grid grid-cols-3 gap-px border-t border-line bg-line sm:grid-cols-6">
        {Array.from({ length: posts }, (_, i) => (
          <div key={i} className="aspect-square bg-surface" />
        ))}
      </div>
    </div>
  );
}

export { Avatar as InstagramAvatar };
