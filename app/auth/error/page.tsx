import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Orbits } from "@/components/brand/illustrations";

export const metadata: Metadata = { title: "Link expired" };

export default function AuthErrorPage() {
  return (
    <main className="flex flex-1 flex-col bg-surface px-6 py-8 sm:px-12">
      <Logo />
      <div className="flex flex-1 items-center justify-center py-12">
        <div className="w-full max-w-md border border-line bg-background p-8 shadow-block-sm [--panel:var(--background)]">
          <Orbits className="size-24 text-foreground" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">That link didn&apos;t work</h1>
          <p className="mt-2 text-sm text-muted">It may have expired or already been used.</p>
          <Link href="/login" className="btn btn-primary mt-6">Back to sign in</Link>
        </div>
      </div>
    </main>
  );
}
