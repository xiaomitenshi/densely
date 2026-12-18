import type { Metadata } from "next";
import { PageLoader } from "@/components/brand/loader";

export const metadata: Metadata = { title: "Audience" };

/**
 * Audience isn't built yet. For now this page stays on its loading state on
 * purpose, as a live preview of the loader. Replace it when Audience lands.
 */
export default function AudiencePage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Audience</h1>
        <p className="text-sm text-muted">Loading…</p>
      </header>
      <PageLoader className="h-96" label="Loading audience" />
    </>
  );
}
