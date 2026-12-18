import { disconnectChannel } from "@/app/app/channels/actions";
import { CHANNEL_GROUPS, channelsFromTouchpoints, type Channel } from "@/lib/channels";
import type { ListedConnection } from "@/lib/channels/connections";

export type ChannelReadiness = { ready: boolean; note: string };

/** Channel directory: popular platforms, then other touchpoint platforms, then every group. */
export function ChannelList({
  touchpoints,
  connections,
  readiness,
}: {
  touchpoints: string[];
  connections: ListedConnection[];
  readiness: Record<string, ChannelReadiness>;
}) {
  const linked = channelsFromTouchpoints(touchpoints);
  const byPlatform = new Map(connections.map((connection) => [connection.platform, connection]));
  const [popular, ...groups] = CHANNEL_GROUPS;
  // Popular platforms always show in full (with the handle when linked); other
  // linked platforms are pulled up into "From your touchpoints".
  const yours = groups.flatMap((g) => g.channels).filter((c) => linked.has(c.id));
  return (
    <div className="flex flex-col gap-8">
      <Group title={popular.title} count={popular.channels.length} columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        {popular.channels.map((c) => (
          <ChannelTile key={c.id} channel={c} handle={linked.get(c.id)} connection={byPlatform.get(c.id)} readiness={readiness[c.id]} />
        ))}
      </Group>
      {yours.length > 0 && (
        <Group title="From your touchpoints" count={yours.length}>
          {yours.map((c) => (
            <ChannelTile key={c.id} channel={c} handle={linked.get(c.id)} connection={byPlatform.get(c.id)} readiness={readiness[c.id]} />
          ))}
        </Group>
      )}
      {groups.map((g) => {
        const rest = g.channels.filter((c) => !linked.has(c.id));
        if (rest.length === 0) return null;
        return (
          <Group key={g.id} title={g.title} count={rest.length}>
            {rest.map((c) => (
              <ChannelTile key={c.id} channel={c} connection={byPlatform.get(c.id)} readiness={readiness[c.id]} />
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
  children,
}: {
  title: string;
  count: number;
  columns?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 className="flex items-baseline gap-2 text-sm font-semibold tracking-tight">
          {title} <span className="text-xs font-normal text-muted">{count}</span>
        </h2>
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

const chip = "inline-flex h-7 items-center border border-line px-2 text-[11px] font-medium";

function accountLabel(username: string) {
  if (username.startsWith("@") || username.includes("/")) return username;
  return `@${username}`;
}

function formatConnected(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** `handle` is set (possibly "") when the platform is one of the touchpoints. */
function ChannelTile({
  channel,
  handle,
  connection,
  readiness,
}: {
  channel: Channel;
  handle?: string;
  connection?: ListedConnection;
  readiness?: ChannelReadiness;
}) {
  const fromTouchpoints = handle !== undefined;
  const ready = readiness?.ready ?? false;
  const note = readiness?.note ?? "This platform needs a developer app before it can be connected.";
  const connectedOn = connection ? formatConnected(connection.connectedAt) : "";
  return (
    <li className="relative -mt-px -ml-px flex flex-col gap-4 border border-line bg-background p-5">
      {fromTouchpoints && (
        <span className="absolute top-3 right-3 size-2 rounded-full bg-blush" aria-hidden="true" />
      )}
      <Logo channel={channel} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{channel.name}</p>
        <p className="truncate text-xs text-muted">
          {connection ? (
            <span className="text-foreground">{accountLabel(connection.username)}</span>
          ) : fromTouchpoints ? (
            <span className="text-foreground">{handle || "Linked"}</span>
          ) : (
            channel.about
          )}
        </p>
        {connection && connectedOn ? <p className="truncate text-[11px] text-muted">Connected {connectedOn}</p> : null}
      </div>
      <div className="mt-auto">
        {connection ? (
          <div className="flex gap-2">
            {ready ? (
              <a className={`${chip} min-w-0 flex-1 justify-center`} href={`/api/channels/${channel.id}/connect?reconnect=1`}>
                Reconnect
              </a>
            ) : (
              <span className={`${chip} min-w-0 flex-1 justify-center text-muted`}>Connected</span>
            )}
            <form action={disconnectChannel} className="flex">
              <input type="hidden" name="platform" value={channel.id} />
              <button
                type="submit"
                title="Disconnect"
                aria-label={`Disconnect ${channel.name}`}
                className={`${chip} w-7 shrink-0 cursor-pointer justify-center bg-background px-0 text-muted hover:text-foreground`}
              >
                <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                  <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1M2.5 2.5l11 11" />
                </svg>
              </button>
            </form>
          </div>
        ) : ready ? (
          <a className={`${chip} border-brand bg-brand text-white`} href={`/api/channels/${channel.id}/connect`}>
            Connect
          </a>
        ) : (
          <span className={`${chip} text-muted`} title={note}>
            Needs setup
            <span className="sr-only">. {note}</span>
          </span>
        )}
      </div>
    </li>
  );
}
