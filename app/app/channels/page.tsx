import { Loader } from "@/components/brand/loader";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ChannelList } from "@/app/_dashboard/channel-list";
import { InstagramAccount } from "@/app/_dashboard/instagram";
import { getBusiness } from "@/lib/business";
import { ALL_CHANNELS, CHANNEL_GROUPS } from "@/lib/channels";
import { getConnections } from "@/lib/connections";
import { listConnections } from "@/lib/channels/connections";
import { channelConnectedMessage, channelErrorMessage, oneParam } from "@/lib/channels/messages";
import { channelReadiness } from "@/lib/channels/providers";

export const metadata: Metadata = { title: "Channels" };

/**
 * Social accounts the business can connect. A provider with its env vars and
 * the server secrets shows Connect; anything else stays on Needs setup.
 */
export default function ChannelsPage({ searchParams }: PageProps<"/app/channels">) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
        <p className="text-sm text-muted">Connect the accounts you publish from. Platforms that still need a developer app are marked Needs setup.</p>
      </header>
      <Suspense fallback={<ChannelsSkeleton />}>
        <Channels searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Channels({ searchParams }: { searchParams: PageProps<"/app/channels">["searchParams"] }) {
  const business = await getBusiness();
  if (!business) redirect("/app"); // finish onboarding first
  const [{ rows, loadError }, query, profiles] = await Promise.all([listConnections(), searchParams, getConnections()]);
  const instagram = profiles.find((c) => c.platform === "instagram");
  const connected = new Set(rows.map((row) => row.platform));
  const error = channelErrorMessage(oneParam(query.error));
  const success = channelConnectedMessage(oneParam(query.connected), connected);
  const readiness = Object.fromEntries(ALL_CHANNELS.map((channel) => [channel.id, channelReadiness(channel.id)]));

  return (
    <>
      {loadError ? <Notice tone="error">Connections could not be loaded. Refresh the page to try again.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? <Notice tone="ok">{success}</Notice> : null}
      {/* Instagram also shows its live numbers and recent posts. */}
      {instagram ? <InstagramAccount connection={instagram} /> : null}
      <ChannelList touchpoints={business.touchpoints} connections={rows} readiness={readiness} />
    </>
  );
}

function Notice({ tone, children }: { tone: "error" | "ok"; children: ReactNode }) {
  return (
    <p className="flex items-start gap-3 border border-line bg-background px-4 py-3 text-sm" role={tone === "error" ? "alert" : "status"}>
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${tone === "error" ? "bg-blush" : "bg-brand"}`} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function ChannelsSkeleton() {
  return (
    <section className="flex flex-col gap-3" aria-busy="true">
      <div className="flex min-h-8 items-center">
        <h2 className="text-sm font-semibold tracking-tight">{CHANNEL_GROUPS[0].title}</h2>
      </div>
      <div className="grid grid-cols-2 pt-px pl-px sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="-mt-px -ml-px flex h-44 items-center justify-center border border-line bg-background">
            <Loader label={i === 0 ? "Loading channels" : undefined} className="text-[10px] text-foreground" />
          </div>
        ))}
      </div>
    </section>
  );
}
