import { PanelSkeleton } from "@/components/brand/loader";
import { Suspense } from "react";
import { getBusiness } from "@/lib/business";
import { getConnections } from "@/lib/connections";
import { Dashboard } from "../_dashboard/dashboard";
import { OnboardingModal } from "../onboarding/onboarding-modal";

/** Dashboard once onboarded; otherwise the onboarding modal over an empty shell. */
async function Workspace() {
  const business = await getBusiness();
  if (!business) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome</h1>
        <OnboardingModal />
      </>
    );
  }
  return <Dashboard business={business} connections={await getConnections()} />;
}

function WorkspaceSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PanelSkeleton dark className="h-52" label="Loading your workspace" />
      <div className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex h-20 items-center justify-center bg-background">
            <span className="swap-loader text-[9px] text-foreground" aria-hidden="true" />
          </div>
        ))}
      </div>
      <PanelSkeleton title="Brand kit" className="h-40" />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <PanelSkeleton title="Performance" className="h-72" />
        <PanelSkeleton title="Touchpoints" className="h-72" />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <Workspace />
    </Suspense>
  );
}
