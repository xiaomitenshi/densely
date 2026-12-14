import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChannelList } from "@/app/_dashboard/channel-list";
import { InstagramAccount } from "@/app/_dashboard/instagram";
import { getBusiness } from "@/lib/business";
import { getConnections } from "@/lib/connections";
import { INSTAGRAM_STATUS } from "@/lib/instagram";

export const metadata: Metadata = { title: "Channels" };

/**
 * Social platforms to connect. Instagram connects for real (OAuth via the
 * `instagram` Edge Function); the rest are an honest "Soon". Platforms the
 * business already listed as touchpoints are surfaced with their handle.
 */
export default function ChannelsPage({ searchParams }: PageProps<"/channels">) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
        <p className="text-sm text-muted">Connect your accounts to publish and track performance in one place.</p>
      </header>
      <Suspense>
        <Status searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<ChannelsSkeleton />}>
        <Channels />
      </Suspense>
    </>
  );
}

/** Result of the Instagram OAuth round trip (?instagram=connected|denied|…). */
async function Status({ searchParams }: { searchParams: PageProps<"/channels">["searchParams"] }) {
  const value = (await searchParams).instagram;
  const status = typeof value === "string" ? INSTAGRAM_STATUS[value] : undefined;
  if (!status) return null;
  return (
    <p role="status" className="flex items-start gap-3 border border-line bg-background px-4 py-3 text-sm">
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${status.tone === "ok" ? "bg-brand" : "bg-blush"}`} aria-hidden="true" />
      <span>{status.text}</span>
    </p>
  );
}

async function Channels() {
  const [business, connections] = await Promise.all([getBusiness(), getConnections()]);
  if (!business) redirect("/"); // finish onboarding first
  const instagram = connections.find((c) => c.platform === "instagram");
  return (
    <>
      {instagram ? (
        <InstagramAccount connection={instagram} />
      ) : (
        <p className="flex items-start gap-3 border border-line bg-background px-4 py-3 text-sm">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
          <span>
            Instagram can be connected now.{" "}
            <span className="text-muted">It needs a professional (business or creator) account. Other platforms are coming soon.</span>
          </span>
        </p>
      )}
      <ChannelList
        touchpoints={business.touchpoints}
        name={business.name}
        summary={business.ideal_customer}
        connected={new Map(connections.map((c) => [c.platform, c.username]))}
      />
    </>
  );
}

function ChannelsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-[78px] border border-line bg-background motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
