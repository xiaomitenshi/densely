import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Stack } from "@/components/brand/illustrations";
import { getBusiness } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";
import { signout } from "./login/actions";
import { OnboardingModal } from "./onboarding/onboarding-modal";

async function getEmail() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.email as string | undefined) ?? "";
}

/** People are circles: the avatar is a pink disc with the user's initial. */
async function Account() {
  const email = await getEmail();
  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-sm text-muted sm:inline">{email}</span>
      <span className="grid size-8 place-items-center rounded-full bg-blush text-xs font-semibold text-[#0b0a10] uppercase">
        {email.charAt(0) || "?"}
      </span>
      <form action={signout}>
        <button className="btn btn-secondary h-8 px-3 text-xs">Sign out</button>
      </form>
    </div>
  );
}

/** Greets by business name once onboarded; otherwise opens onboarding. */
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
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{business.name}</h1>
      <section className="flex flex-col items-center gap-4 border border-line bg-background px-8 py-16 text-center shadow-block-sm [--panel:var(--background)]">
        <Stack className="size-28 text-foreground" />
        <h2 className="font-semibold tracking-tight">Your workspace is ready</h2>
      </section>
    </>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="border-b border-line bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Logo />
          <Suspense fallback={<span className="size-8 rounded-full bg-line" />}>
            <Account />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
        <Suspense fallback={<div className="h-8 w-48 bg-line" />}>
          <Workspace />
        </Suspense>
      </main>
    </div>
  );
}
