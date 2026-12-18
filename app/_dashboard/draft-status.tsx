"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader } from "@/components/brand/loader";
import { activeAgents, useCanvas } from "@/lib/blog-canvas-store";

/**
 * A post being written on the canvas, shown in the shell on every other page,
 * so the user can browse while the agents work and get back in one click.
 */
export function DraftStatus({ compact = false }: { compact?: boolean }) {
  const state = useCanvas();
  const pathname = usePathname();
  if (!state.request || pathname === "/app/blog/new") return null;
  const working = activeAgents(state).length;
  const label = working > 0 ? `Writing post · ${working} ${working === 1 ? "agent" : "agents"}` : "Post ready to review";
  return (
    <Link
      href="/app/blog/new"
      className={`flex items-center gap-2 border border-line bg-surface text-xs hover:border-brand ${compact ? "mx-3 my-2 px-3 py-2" : "mx-3 mt-3 px-3 py-2.5"}`}
      title={state.request.topic}>
      {working > 0 ? (
        <Loader className="text-[8px] text-foreground" />
      ) : (
        <span className="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{label}</span>
        <span className="truncate text-muted">{state.request.topic}</span>
      </span>
    </Link>
  );
}
