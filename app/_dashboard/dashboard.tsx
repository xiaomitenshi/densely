import Link from "next/link";
import { Suspense } from "react";
import { CustomerTypeGlyph } from "@/components/brand/customer-type-glyph";
import { Density } from "@/components/brand/illustrations";
import { WaveField } from "@/components/brand/wave-field";
import { GOAL_COLORS, Tag } from "@/components/ui/tag";
import { CUSTOMER_BASES, CUSTOMER_TYPES, MARKETING_GOALS, REGIONS } from "@/lib/onboarding/options";
import type { Tables } from "@/lib/supabase/database.types";
import { LinkPreview } from "../onboarding/link-preview";
import { BrandKitPanel } from "./brand-kit";
import { InstagramAvatar, InstagramLive, LiveSkeleton } from "./instagram";

type Business = Tables<"businesses">;
type Connection = Tables<"channel_connections">;

const labelOf = <T extends readonly { value: string; label: string }[]>(opts: T, v: string | null) =>
  opts.find((o) => o.value === v)?.label;

/**
 * Overview for an onboarded business. Everything shown is the business's own
 * data from onboarding; features that don't exist yet (channels, campaigns,
 * analytics) get honest empty states rather than placeholder numbers.
 */
export function Dashboard({ business, connections }: { business: Business; connections: Connection[] }) {
  const instagram = connections.find((c) => c.platform === "instagram");
  const type = CUSTOMER_TYPES.find((t) => t.value === business.customer_type);
  const regions = business.customer_regions.map((r) => labelOf(REGIONS, r)).filter(Boolean) as string[];
  const goals = MARKETING_GOALS.filter((g) => business.marketing_goals.includes(g.value));
  const since = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(business.created_at),
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Hero: always dark, like the login panel. */}
      <section className="relative grid overflow-hidden border border-line bg-[#0b0a10] text-white shadow-block md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className="relative z-10 flex flex-col gap-3 p-6 sm:p-8">
          <p className="text-xs font-medium text-white/60">Workspace · since {since}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{business.name}</h1>
          {/* Long summaries scroll inside a fixed area (thin scrollbar, faded
              edges) so the hero keeps its height. Focusable for keyboard scrolling. */}
          <div
            tabIndex={0}
            aria-label="Summary"
            className="summary-scroll max-h-[4.5rem] max-w-prose overflow-y-auto overscroll-contain pr-2 text-sm/6 text-white/70 outline-none focus-visible:ring-1 focus-visible:ring-white/40"
          >
            <p>{business.ideal_customer}</p>
          </div>
          {goals.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2" aria-label="Marketing goals">
              {goals.map((g) => (
                <li key={g.value}>
                  <Tag color={GOAL_COLORS[g.value]} selected>
                    {g.label}
                  </Tag>
                </li>
              ))}
            </ul>
          )}
        </div>
        <WaveField className="hidden h-full min-h-48 w-full text-white md:block" />
      </section>

      {/* Profile at a glance */}
      <section aria-label="Profile at a glance" className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
        <Stat label="Sells to">
          <span className="flex items-center gap-2">
            {type && <CustomerTypeGlyph type={type.value} className="h-5 w-7 text-foreground" />}
            {type ? `${type.label} · ${type.hint}` : "—"}
          </span>
        </Stat>
        <Stat label="Touchpoints">{business.touchpoints.length}</Stat>
        <Stat label="Regions">
          <span className="truncate" title={regions.join(", ")}>
            {regions.length <= 2 ? regions.join(", ") : `${regions.length} regions`}
          </span>
        </Stat>
        <Stat label="Customer base">{labelOf(CUSTOMER_BASES, business.customer_base) ?? "Not set"}</Stat>
      </section>

      <BrandKitPanel business={business} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <GetStarted connected={connections.length > 0} />
          {instagram ? (
            <Panel
              title="Performance"
              action={
                <Link href="/app/channels" className="flex items-center gap-2 text-xs text-muted hover:text-foreground">
                  <span className="[&>img]:size-5 [&>span]:size-5 [&>span]:text-[10px]">
                    <InstagramAvatar src={instagram.avatar_url} name={instagram.username} />
                  </span>
                  @{instagram.username}
                </Link>
              }
            >
              <Suspense fallback={<LiveSkeleton connection={instagram} posts={6} />}>
                <InstagramLive connection={instagram} posts={6} />
              </Suspense>
            </Panel>
          ) : (
          <Panel title="Performance">
            <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
              <Density animated className="size-24 text-foreground" />
              <div>
                <p className="font-semibold tracking-tight">No data yet</p>
                <p className="mt-1 text-sm text-muted">Reach, engagement and conversions show up here once a channel is connected.</p>
              </div>
              <Link href="/app/channels" className="btn btn-primary">
                Connect a channel
              </Link>
            </div>
          </Panel>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Touchpoints" count={business.touchpoints.length}>
            <ul className="flex flex-col gap-3 p-4">
              {business.touchpoints.map((url) => (
                <li key={url}>
                  <LinkPreview input={url} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 bg-background px-5 py-4">
      <span className="text-xs text-muted">{label}</span>
      <span className="flex min-w-0 text-base font-semibold tracking-tight">{children}</span>
    </div>
  );
}

function Panel({ title, count, action, children }: { title: string; count?: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-line bg-background">
      <header className="flex h-12 items-center gap-2 border-b border-line px-4">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {count !== undefined && <span className="text-xs text-muted">{count}</span>}
        {action && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  );
}

function GetStarted({ connected }: { connected: boolean }) {
  const STEPS: { title: string; body: string; done: boolean; href?: string }[] = [
    { title: "Set up your profile", body: "Business, touchpoints and customers.", done: true },
    { title: "Connect your channels", body: "Link your social and web accounts to pull in performance.", done: connected, href: "/app/channels" },
    { title: "Create your first campaign", body: "Plan content around your goals.", done: false },
    { title: "Invite your team", body: "Work on campaigns together.", done: false },
  ];
  const done = STEPS.filter((s) => s.done).length;
  return (
    <section className="relative border border-line bg-background shadow-block-sm">
      {/* Brand accent: the pink dot on the card corner. */}
      <span className="absolute -top-1.5 -right-1.5 size-3 rounded-full bg-blush" aria-hidden="true" />
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Get started</h2>
          <p className="text-xs text-muted">
            {done} of {STEPS.length} done
          </p>
        </div>
        <div className="flex gap-1" aria-hidden="true">
          {STEPS.map((s) => (
            <span key={s.title} className={`h-1.5 w-8 ${s.done ? "bg-brand" : "bg-line"}`} />
          ))}
        </div>
      </header>
      <ol className="divide-y divide-line">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-center gap-4 px-4 py-3.5">
            <span
              className={`grid size-7 shrink-0 place-items-center text-xs font-semibold ${
                s.done ? "bg-brand text-white" : "border border-line text-muted"
              }`}
              aria-hidden="true"
            >
              {s.done ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium ${s.done ? "text-muted line-through decoration-line" : ""}`}>{s.title}</p>
              <p className="truncate text-xs text-muted">{s.body}</p>
            </div>
            {s.done ? (
              <span className="sr-only">Done</span>
            ) : s.href ? (
              <Link href={s.href} className="btn btn-secondary h-8 shrink-0 px-3 text-xs">
                Open channels
              </Link>
            ) : (
              <span className="shrink-0 border border-line px-2 py-0.5 text-[11px] font-medium text-muted">Soon</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
