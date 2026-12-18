import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Account, AccountFallback } from "../_dashboard/account";
import { MobileNav } from "../_dashboard/nav";
import { Sidebar } from "../_dashboard/sidebar";

/** Signed-in app shell: sidebar on desktop, top bar + tabs on mobile. */
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 bg-surface">
      <Sidebar account={<Suspense fallback={<AccountFallback />}><Account /></Suspense>} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-line bg-background px-5 md:hidden">
          <Logo href="/app" />
          <Suspense fallback={<AccountFallback />}>
            <Account compact />
          </Suspense>
        </header>
        <MobileNav />
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
