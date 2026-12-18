"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { DraftStatus } from "./draft-status";

/** Small geometric glyphs built from the brand primitives (squares + circles). */
const ICONS = {
  overview: (
    <>
      <rect x="2" y="2" width="5" height="5" />
      <rect x="9" y="2" width="5" height="5" />
      <rect x="2" y="9" width="5" height="5" />
      <circle cx="11.5" cy="11.5" r="2.5" />
    </>
  ),
  brand: (
    <>
      <rect x="2.5" y="2.5" width="11" height="11" />
      <circle cx="8" cy="8" r="2.75" />
    </>
  ),
  channels: (
    <>
      <circle cx="4" cy="8" r="2" />
      <circle cx="12" cy="4" r="2" />
      <circle cx="12" cy="12" r="2" />
      <path d="M5.8 7.1l4.4-2.2M5.8 8.9l4.4 2.2" />
    </>
  ),
  campaigns: <path d="M3 13V3l10 5-10 5z" />,
  audience: (
    <>
      <circle cx="5.5" cy="8" r="3" />
      <circle cx="10.5" cy="8" r="3" />
    </>
  ),
  content: (
    <>
      <rect x="2.5" y="2.5" width="11" height="11" />
      <path d="M5 6h6M5 8.5h6M5 11h3.5" />
    </>
  ),
  analytics: <path d="M3 13V9M8 13V3M13 13V6" />,
  settings: (
    <>
      <circle cx="8" cy="8" r="2.5" />
      <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" />
    </>
  ),
} as const;

type Item = { id: keyof typeof ICONS; label: string; href?: string };

export const NAV: Item[] = [
  { id: "overview", label: "Overview", href: "/app" },
  { id: "brand", label: "Brand", href: "/app/brand" },
  { id: "channels", label: "Channels", href: "/app/channels" },
  { id: "campaigns", label: "Campaigns" },
  { id: "audience", label: "Audience", href: "/app/audience" },
  { id: "content", label: "Blog", href: "/app/blog" },
  { id: "analytics", label: "Analytics" },
];
const SETTINGS: Item = { id: "settings", label: "Settings", href: "/app/settings" };

function Icon({ id }: { id: Item["id"] }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}

function NavItem({ item, active }: { item: Item; active: boolean }) {
  if (!item.href) {
    // Not built yet: visible so the product's shape is clear, but not a link.
    return (
      <span aria-disabled="true" className="flex h-9 items-center gap-3 px-3 text-sm text-muted">
        <Icon id={item.id} />
        {item.label}
        <span className="ml-auto text-[10px] font-medium tracking-wide uppercase">Soon</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-9 items-center gap-3 px-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
        active ? "bg-surface font-medium before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-brand" : "hover:bg-surface"
      }`}>
      <Icon id={item.id} />
      {item.label}
    </Link>
  );
}

const isActive = (pathname: string, href?: string) =>
  !!href && (href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`));

// On dynamic routes (e.g. /blog/[id]) the pathname is request-time data, so
// the components reading it sit in Suspense; the fallback is the same nav
// without the active highlight, so the shell still prerenders.

/** Sidebar navigation (desktop). */
export function SideNav() {
  return (
    <Suspense fallback={<SideNavView pathname="" />}>
      <SideNavLive />
    </Suspense>
  );
}

function SideNavLive() {
  return <SideNavView pathname={usePathname()} />;
}

function SideNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 p-3">
      {NAV.map((item) => (
        <NavItem key={item.id} item={item} active={isActive(pathname, item.href)} />
      ))}
      <div className="mt-auto">
        <NavItem item={SETTINGS} active={isActive(pathname, SETTINGS.href)} />
      </div>
    </nav>
  );
}

/** Built sections as tabs under the mobile top bar (the sidebar is hidden below md). */
export function MobileNav() {
  return (
    <>
      <Suspense fallback={<MobileNavView pathname="" />}>
        <MobileNavLive />
      </Suspense>
      <Suspense fallback={null}>
        <div className="md:hidden">
          <DraftStatus compact />
        </div>
      </Suspense>
    </>
  );
}

function MobileNavLive() {
  return <MobileNavView pathname={usePathname()} />;
}

function MobileNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" className="flex gap-1 border-b border-line bg-background px-3 md:hidden">
      {[...NAV, SETTINGS]
        .filter((i) => i.href)
        .map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.id}
              href={item.href!}
              aria-current={active ? "page" : undefined}
              className={`flex h-10 items-center gap-2 border-b-2 px-2 text-sm ${active ? "border-brand font-medium" : "border-transparent text-muted"}`}>
              <Icon id={item.id} />
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
