import { CHANNEL_GROUPS, channelsFromTouchpoints, type Channel } from "@/lib/channels";
import { SetupPopular, type SetupPlatform } from "./setup-popular";

/** A handle that fits every popular platform (X caps handles at 15 characters). */
function suggestHandle(name: string) {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 15);
}

/** A bio short enough for Instagram (150 characters), cut at a word. */
function suggestBio(summary: string) {
  const s = summary.replace(/\s+/g, " ").trim();
  if (s.length <= 150) return s;
  return `${s.slice(0, 149).replace(/\s+\S*$/, "")}…`;
}

/** Channel directory: popular platforms, then other touchpoint platforms, then every group. */
export function ChannelList({
  touchpoints,
  name,
  summary,
  connected,
}: {
  touchpoints: string[];
  name: string;
  summary: string;
  connected: Map<string, string>; // channel id → connected username
}) {
  const linked = channelsFromTouchpoints(touchpoints);
  const [popular, ...groups] = CHANNEL_GROUPS;
  // Popular platforms always show in full (with the handle when linked); other
  // linked platforms are pulled up into "From your touchpoints".
  const yours = groups.flatMap((g) => g.channels).filter((c) => linked.has(c.id));
  const setup: SetupPlatform[] = popular.channels.flatMap((c) =>
    c.signup
      ? [{ id: c.id, name: c.name, color: c.color, ink: c.ink, path: c.icon?.path, mark: c.mark, hosts: c.hosts, signup: c.signup, handle: linked.get(c.id) }]
      : [],
  );
  return (
    <div className="flex flex-col gap-8">
      <Group title={popular.title} count={popular.channels.length} columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-6"
        action={<SetupPopular platforms={setup} suggestedHandle={suggestHandle(name)} bio={suggestBio(summary)} />}>
        {popular.channels.map((c) => (
          <ChannelTile key={c.id} channel={c} handle={linked.get(c.id)} connectedAs={connected.get(c.id)} />
        ))}
      </Group>
      {yours.length > 0 && (
        <Group title="From your touchpoints" count={yours.length}>
          {yours.map((c) => (
            <ChannelTile key={c.id} channel={c} handle={linked.get(c.id)} />
          ))}
        </Group>
      )}
      {groups.map((g) => {
        const rest = g.channels.filter((c) => !linked.has(c.id));
        if (rest.length === 0) return null;
        return (
          <Group key={g.id} title={g.title} count={rest.length}>
            {rest.map((c) => (
              <ChannelTile key={c.id} channel={c} />
            ))}
          </Group>
        );
      })}
    </div>
  );
}

/**
 * A seamless 1px grid: each tile draws its own border and overlaps its
 * neighbours by 1px, so a short last row doesn't leave gaps.
 */
function Group({
  title,
  count,
  columns = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5",
  action,
  children,
}: {
  title: string;
  count: number;
  columns?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 className="flex items-baseline gap-2 text-sm font-semibold tracking-tight">
          {title} <span className="text-xs font-normal text-muted">{count}</span>
        </h2>
        {action}
      </div>
      <ul className={`grid pt-px pl-px ${columns}`}>{children}</ul>
    </section>
  );
}

/** Official mark on a tile in the brand's color; monogram when there's no icon. */
function Logo({ channel }: { channel: Channel }) {
  return (
    <span
      style={{ backgroundColor: channel.color, color: channel.ink }}
      className="grid size-12 shrink-0 place-items-center ring-1 ring-line ring-inset"
      aria-hidden="true"
    >
      {channel.icon ? (
        <svg viewBox="0 0 24 24" className="size-6" fill="currentColor">
          <path d={channel.icon.path} />
        </svg>
      ) : (
        <span className="text-base font-bold tracking-tight">{channel.mark}</span>
      )}
    </span>
  );
}

// Platforms whose account connection (OAuth) is built, with their start route.
const CONNECT_ROUTES: Record<string, string> = { instagram: "/channels/instagram/connect" };

/** `handle` is set (possibly "") when the platform is one of the touchpoints. */
function ChannelTile({ channel, handle, connectedAs }: { channel: Channel; handle?: string; connectedAs?: string }) {
  const fromTouchpoints = handle !== undefined;
  const connectRoute = CONNECT_ROUTES[channel.id];
  return (
    <li className="relative -mt-px -ml-px flex flex-col gap-4 border border-line bg-background p-5">
      {fromTouchpoints && (
        <span className="absolute top-3 right-3 size-2 rounded-full bg-blush" aria-hidden="true" />
      )}
      <Logo channel={channel} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{channel.name}</p>
        <p className="truncate text-xs text-muted">
          {connectedAs ? (
            <span className="text-foreground">@{connectedAs}</span>
          ) : fromTouchpoints ? (
            <span className="text-foreground">{handle || "Linked"}</span>
          ) : (
            channel.about
          )}
        </p>
      </div>
      {connectedAs ? (
        <span className="flex items-center gap-1.5 self-start border border-line px-2 py-0.5 text-[11px] font-medium">
          <span className="size-1.5 rounded-full bg-blush" aria-hidden="true" />
          Connected
        </span>
      ) : connectRoute ? (
        // A plain link: the route handler redirects to Instagram (no prefetch).
        <a href={connectRoute} className="btn btn-primary h-7 self-start px-3 text-xs">
          Connect
        </a>
      ) : (
        // Other platforms need their own OAuth apps; not built yet.
        <span
          className="self-start border border-line px-2 py-0.5 text-[11px] font-medium text-muted"
          title="Connecting accounts is coming soon"
        >
          Connect · Soon
        </span>
      )}
    </li>
  );
}
