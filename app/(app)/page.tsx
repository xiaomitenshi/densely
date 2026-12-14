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
    <div className="flex flex-col gap-6" aria-label="Loading">
      <div className="h-52 border border-line bg-background motion-safe:animate-pulse" />
      <div className="h-20 border border-line bg-background motion-safe:animate-pulse" />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="h-72 border border-line bg-background motion-safe:animate-pulse" />
        <div className="h-72 border border-line bg-background motion-safe:animate-pulse" />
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
