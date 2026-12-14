import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { brandTokens } from "@/lib/blog";
import { brandIdentity } from "@/lib/brand";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { websiteFromTouchpoints } from "@/lib/channels";
import { BrandKitPanel } from "../../_dashboard/brand-kit";
import { BrandForm } from "./brand-form";

export const metadata: Metadata = { title: "Brand" };

/** One place for the brand's name, logo and design language. */
export default function BrandPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Brand</h1>
        <p className="text-sm text-muted">Your name, logo and design language, used on everything Zensely makes for you.</p>
      </header>
      <Suspense fallback={<div className="h-96 border border-line bg-background motion-safe:animate-pulse" aria-label="Loading" />}>
        <Brand />
      </Suspense>
    </>
  );
}

async function Brand() {
  const business = await getBusiness();
  if (!business) redirect("/"); // finish onboarding first
  const identity = brandIdentity(business);
  const t = brandTokens(parseBrandKit(business.brand_kit));

  return (
    <>
      <BrandForm
        ownerId={business.owner_id}
        initialName={identity.name}
        initialMode={identity.mode}
        detectedLogo={identity.detectedLogo}
        customLogo={identity.customLogo}
        website={websiteFromTouchpoints(business.touchpoints)}
        preview={{ bg: t.bg, text: t.text, heading: t.heading, line: `color-mix(in srgb, ${t.text} 14%, ${t.bg})` }}
      />
      <BrandKitPanel business={business} />
    </>
  );
}
