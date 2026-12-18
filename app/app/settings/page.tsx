import type { Metadata } from "next";
import { Suspense } from "react";
import { PanelSkeleton } from "@/components/brand/loader";
import { getBusiness } from "@/lib/business";
import { canResetOrganization } from "@/lib/dev-access";
import { createClient } from "@/lib/supabase/server";
import { ResetOrganization } from "./reset-organization";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted">Your account and workspace.</p>
      </header>
      <Suspense fallback={<PanelSkeleton title="Account" className="h-20" label="Loading settings" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? "";
  const business = await getBusiness();

  return (
    <div className="flex flex-col gap-6">
      <Panel title="Account">
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-muted">Email</dt>
          <dd className="truncate">{email || "—"}</dd>
          <dt className="text-muted">Organization</dt>
          <dd className="truncate">{business?.name ?? "Not set up yet"}</dd>
        </dl>
      </Panel>
      {canResetOrganization(email) && (
        <Panel title="Prototype tools" text="Only visible to allowed accounts. Use it to run onboarding again with new details.">
          <ResetOrganization name={business?.name ?? null} />
        </Panel>
      )}
    </div>
  );
}

function Panel({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col border border-line bg-background">
      <header className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {text && <p className="text-xs text-muted">{text}</p>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
