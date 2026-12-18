import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { DraftStatus } from "./draft-status";
import { SideNav } from "./nav";

export function Sidebar({ account }: { account: React.ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-background md:flex">
      <div className="flex h-14 items-center border-b border-line px-5">
        <Logo href="/app" />
      </div>
      <Suspense fallback={null}>
        <DraftStatus />
      </Suspense>
      <SideNav />
      <div className="border-t border-line p-3">{account}</div>
    </aside>
  );
}
