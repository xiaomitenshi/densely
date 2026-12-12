import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChannelList } from "@/app/_dashboard/channel-list";
import { getBusiness } from "@/lib/business";

export const metadata: Metadata = { title: "Channels" };

/**
 * Social platforms to connect. Account connections (OAuth per platform) aren't
 * built yet, so every Connect button is an honest "Coming soon"; platforms the
 * business already listed as touchpoints are surfaced first with their handle.
 */
export default function ChannelsPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
        <p className="text-sm text-muted">Connect your accounts to publish and track performance in one place.</p>
      </header>
      <p className="flex items-start gap-3 border border-line bg-background px-4 py-3 text-sm">
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
        <span>
          Account connections are coming soon.{" "}
          <span className="text-muted">Platforms from your touchpoints are listed first so they&apos;re ready when it lands.</span>
        </span>
      </p>
      <Suspense fallback={<ChannelsSkeleton />}>
        <Channels />
      </Suspense>
    </>
  );
}

async function Channels() {
  const business = await getBusiness();
  if (!business) redirect("/"); // finish onboarding first
  return <ChannelList touchpoints={business.touchpoints} name={business.name} summary={business.ideal_customer} />;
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
