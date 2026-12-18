import { PanelSkeleton } from "@/components/brand/loader";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { brandIdentity } from "@/lib/brand";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { websiteFromTouchpoints } from "@/lib/channels";
import { BrandKitPanel } from "../../_dashboard/brand-kit";
import { BrandForm, type DefaultFonts } from "./brand-form";
import { parseBrandFonts } from "@/lib/fonts";
import { parseBrandStyle } from "@/lib/brand-style";
import { resolveBrandFonts } from "@/lib/fonts-catalog";

export const metadata: Metadata = { title: "Brand" };

/** One place for the brand's name, logo and design language. */
export default function BrandPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Brand</h1>
        <p className="text-sm text-muted">Your name, logo, fonts and design language, used on everything Zensely makes for you.</p>
      </header>
      <Suspense fallback={<BrandSkeleton />}>
        <Brand />
      </Suspense>
    </>
  );
}

/** The page's own layout while it loads: the bar, then each section with its loader. */
function BrandSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex h-[50px] items-center gap-1 border border-line bg-background px-3 text-xs text-muted shadow-block-sm" aria-hidden="true">
        {["Logo", "Colors", "Fonts", "Brand kit"].map((l) => (
          <span key={l} className="px-2 py-1.5">
            {l}
          </span>
        ))}
      </div>
      <PanelSkeleton
        title="Name and logo"
        note="Pick a logo for light and dark mode, then arrange it with your name."
        className="h-[26rem]"
        label="Loading your brand"
      />
      <PanelSkeleton title="Colors" note="Pages follow the reader's light or dark setting." className="h-44" />
      <PanelSkeleton title="Fonts" note="Your website's fonts by default, or any Google Font, with weight and italic." className="h-56" />
      <PanelSkeleton title="Brand kit" className="h-40" />
    </div>
  );
}

async function Brand() {
  const business = await getBusiness();
  if (!business) redirect("/app"); // finish onboarding first
  const identity = brandIdentity(business);
  const kit = parseBrandKit(business.brand_kit);
  // The website's own fonts, shown as each role's default.
  const site = await resolveBrandFonts({}, kit);
  const label = (f: { family: string | null; source: string }, fallback: string) => (f.family ? `From your website · ${f.family}` : fallback);
  const defaultFonts: DefaultFonts = {
    headings: { label: label(site.headings, "System font"), stack: site.headings.stack, google: site.headings.google },
    body: { label: label(site.body, "System font"), stack: site.body.stack, google: site.body.google },
    name: {
      label: site.headings.family ? `Same as headings · ${site.headings.family}` : "Same as headings",
      stack: site.headings.stack,
      google: site.headings.google,
    },
  };

  return (
    <>
      <BrandForm
        ownerId={business.owner_id}
        initialName={identity.name}
        initialLogos={identity.logos}
        detectedLogo={identity.detectedLogo}
        website={websiteFromTouchpoints(business.touchpoints)}
        kit={kit}
        initialFonts={parseBrandFonts(business.brand_fonts)}
        defaultFonts={defaultFonts}
        initialStyle={parseBrandStyle(business.brand_style)}>
        <BrandKitPanel business={business} />
      </BrandForm>
    </>
  );
}
