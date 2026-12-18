import type { Metadata } from "next";
import Link from "next/link";
import { Density, Orbits, Stack } from "@/components/brand/illustrations";
import { AGENT_CAST, Character, type AgentRole } from "@/components/brand/characters";
import { Logo, LogoMark } from "@/components/brand/logo";
import { WaveField } from "@/components/brand/wave-field";
import { CHANNEL_GROUPS } from "@/lib/channels";

export const metadata: Metadata = {
  title: { absolute: "Zensely · On-brand content for enterprise marketing teams" },
  description:
    "Zensely learns your brand system from your own website, then a team of AI agents plans, writes and illustrates long-form content inside it, with your team in control of every word.",
};

/**
 * The public landing page (static). The app lives under /app and is protected
 * by the proxy; every call to action goes to /login, which sends signed-in
 * people straight to /app. Claims here must stay true to what the product
 * does: no invented certifications, customers or numbers.
 */
export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex flex-1 flex-col">
        <Hero />
        <Agents />
        <Platform />
        <UseCases />
        <Security />
        <Steps />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

const NAV = [
  { href: "#agents", label: "Agents" },
  { href: "#platform", label: "Platform" },
  { href: "#use-cases", label: "Use cases" },
  { href: "#security", label: "Security" },
];

function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 sm:px-8 md:gap-8">
        <Logo />
        <nav aria-label="Sections" className="hidden items-center gap-6 text-sm text-muted md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="hover:text-foreground">
              {n.label}
            </a>
          ))}
        </nav>
        {/* Get started is 4px smaller each way: with its down-left block it covers the same box as Sign in. */}
        <div className="ml-auto flex items-start gap-2">
          <Link href="/login" className="btn btn-secondary h-9 w-24 px-0 whitespace-nowrap max-[360px]:hidden sm:w-28">
            Sign in
          </Link>
          <Link href="/login" className="btn btn-primary ml-1 h-8 w-23 px-0 whitespace-nowrap sm:w-27">
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ---------------------------------- hero --------------------------------- */

function Hero() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-24">
        <div className="flex flex-col items-start gap-6">
          <span className="inline-flex items-center gap-2 border border-line bg-surface px-2.5 py-1 text-xs text-muted">
            <span className="size-1.5 rounded-full bg-blush" aria-hidden="true" />
            For enterprise marketing teams
          </span>
          <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Enterprise content that never goes off-brand.
          </h1>
          <p className="max-w-xl text-lg text-muted text-pretty">AI agents that write and illustrate in your brand. Your team approves every word.</p>
          {/* Equal columns: both buttons take the wider one's width. */}
          <div className="inline-grid auto-cols-fr grid-flow-col items-start gap-3 max-[360px]:grid-flow-row">
            {/* 4px smaller each way, so with its block it covers the same box as its neighbor. */}
            <Link href="/login" className="btn btn-primary h-10 w-[calc(100%-4px)] justify-self-end px-4 text-base whitespace-nowrap sm:px-5">
              Get started
            </Link>
            <a href="#agents" className="btn btn-secondary h-11 px-4 text-base whitespace-nowrap sm:px-5">
              Meet the agents
            </a>
          </div>
        </div>
        <CanvasMock />
      </div>
    </section>
  );
}

const RAIL = [
  { short: "Pl", label: "Planner", color: AGENT_CAST.planner.color, state: "Done" },
  { short: "In", label: "Intro", color: AGENT_CAST.illustrator.color, state: "Done" },
  { short: "S1", label: "Section 1", color: AGENT_CAST.writer.color, state: "Writing…" },
  { short: "S2", label: "Section 2", color: AGENT_CAST.closer.color, state: "Writing…" },
  { short: "Cl", label: "Closer", color: "#ef4444", state: "Waiting" },
];

/** A static picture of the blog canvas: agents filling in their parts. Decorative. */
function CanvasMock() {
  return (
    <div className="relative pb-10 sm:pb-0" aria-hidden="true">
      <div className="absolute -top-5 -right-3 hidden size-10 rounded-full bg-blush sm:block" />
      <div className="relative border border-line bg-background shadow-block-lg">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs">
          <span className="font-medium">New post</span>
          <span className="truncate text-muted">· Zero-trust access for regional banks</span>
          <span className="ml-auto flex shrink-0 items-center gap-1.5 text-muted">
            <span className="size-1.5 rounded-full bg-[#10b981] motion-safe:animate-beat" />2 writing
          </span>
        </div>
        <div className="grid sm:grid-cols-[minmax(0,1fr)_9.5rem]">
          <div className="flex flex-col gap-3 bg-surface p-4 sm:p-5">
            <div className="flex flex-col gap-2 border border-line bg-background p-4">
              <p className="text-lg leading-tight font-semibold tracking-tight">Zero-trust access for regional banks: a practical playbook</p>
              <MockPart color={AGENT_CAST.writer.color} label="Section 1">
                <p className="text-sm font-semibold">Why perimeter controls fail modern audits</p>
                <p className="text-xs leading-relaxed text-muted">
                  Most findings trace back to implicit trust inside the network, where a single compromised credential
                  <span className="type-caret" />
                </p>
              </MockPart>
              <MockPart color={AGENT_CAST.closer.color} label="Section 2">
                <p className="text-sm font-semibold">Map each control to the exam manual</p>
                <p className="text-xs leading-relaxed text-muted">
                  Start with identity, the control examiners ask about first
                  <span className="type-caret" />
                </p>
              </MockPart>
              <div className="mt-1 h-2 w-2/3 bg-line" />
              <div className="h-2 w-1/2 bg-line" />
            </div>
          </div>
          <ul className="hidden flex-col border-l border-line sm:flex">
            {RAIL.map((a) => (
              <li key={a.short} className="flex items-center gap-2 border-b border-line px-3 py-2">
                <span
                  className="grid size-6 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-white"
                  style={{ background: a.color, opacity: a.state === "Waiting" ? 0.55 : 1 }}>
                  {a.short}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[11px] font-medium">{a.label}</span>
                  <span className="text-[10px] text-muted">{a.state}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {/* two of the agents at work, standing on the canvas' corner */}
      <div className="absolute -bottom-6 -left-4 flex items-end text-foreground sm:-bottom-10 sm:-left-10">
        <Character role="planner" animated className="h-20 w-auto sm:h-28" />
        <Character role="writer" animated delay={0.8} className="-ml-4 h-16 w-auto sm:h-24" />
      </div>
    </div>
  );
}

function MockPart({ color, label, children }: { color: string; label: string; children: React.ReactNode }) {
  return (
    <div className="relative mt-2 border-l-2 px-3 py-1.5" style={{ borderColor: color, background: `${color}10` }}>
      <span className="absolute -top-2.5 right-2 flex items-center gap-1 border border-line bg-background px-1.5 py-px text-[9px] font-medium">
        <span className="size-2 rounded-full" style={{ background: color }} />
        {label} · writing
      </span>
      {children}
    </div>
  );
}

/* --------------------------------- agents -------------------------------- */

const CAST: { role: AgentRole; job: string; body: string }[] = [
  {
    role: "reader",
    job: "Learns your brand",
    body: "Reads colors, type and voice from your site.",
  },
  {
    role: "planner",
    job: "Outlines the piece",
    body: "Turns a brief into an outline.",
  },
  { role: "writer", job: "Drafts in parallel", body: "One writer per section, all at once." },
  {
    role: "illustrator",
    job: "Draws in your palette",
    body: "Art in your colors and style.",
  },
  { role: "closer", job: "Lands the ask", body: "Writes the call to action." },
  {
    role: "editor",
    job: "Has the final word",
    body: "Edit anything, anytime. Nothing saves without you.",
  },
];

function Agents() {
  return (
    <section id="agents" className="scroll-mt-16 border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 py-20 sm:px-8">
        <SectionTitle eyebrow="The agents" title="A content team that knows your brand book." />
        <ul className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {CAST.map((c, i) => (
            <li key={c.role} className="flex gap-5 bg-background p-6">
              <Character role={c.role} animated delay={i * 0.35} className="h-24 w-auto shrink-0 text-foreground" />
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center gap-2 text-xs font-medium text-muted">
                  <span className="size-2 rounded-full" style={{ background: c.role === "editor" ? "var(--blush)" : AGENT_CAST[c.role].color }} />
                  {AGENT_CAST[c.role].name}
                </span>
                <h3 className="font-semibold tracking-tight">{c.job}</h3>
                <p className="text-sm text-muted text-pretty">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* -------------------------------- platform ------------------------------- */

function Platform() {
  const channels = CHANNEL_GROUPS[0].channels;
  return (
    <section id="platform" className="scroll-mt-16 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8">
        <SectionTitle eyebrow="Platform" title="One source of truth for your brand." />
        <div className="grid gap-px border border-line bg-line md:grid-cols-6">
          <Feature className="md:col-span-3" title="A brand kit with evidence" body="Every trait cites its source.">
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                {["#0b2a5b", "#1f6feb", "#e8eef7", "#0b0a10", "#c8102e"].map((c) => (
                  <span key={c} className="flex flex-col gap-1">
                    <span className="size-10 border border-line" style={{ background: c }} />
                    <span className="font-mono text-[10px] text-muted">{c}</span>
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-muted">
                <span className="font-medium text-foreground">Primary #1f6feb</span> · used on buttons, links and theme-color
              </span>
            </div>
          </Feature>
          <Feature className="md:col-span-3" title="Long-form, written as a team" body="Drafted section by section, edited live.">
            <div className="flex -space-x-2">
              {RAIL.map((a) => (
                <span
                  key={a.short}
                  className="grid size-9 place-items-center rounded-full border-2 border-background text-[10px] font-semibold text-white"
                  style={{ background: a.color }}>
                  {a.short}
                </span>
              ))}
            </div>
          </Feature>
          <Feature className="md:col-span-2" title="On-brand illustrations" body="Cover and section art in your palette.">
            <Orbits animated className="h-20 w-auto text-foreground" />
          </Feature>
          <Feature className="md:col-span-2" title="Light and dark, both right" body="Logos and palettes for each mode.">
            <div className="flex">
              <span className="grid size-16 place-items-center border border-line bg-white">
                <LogoMark className="size-8 [--brand:#5e17eb] [--logo-circle:#ff66c4] [--logo-shadow:rgb(255_255_255/0.32)]" />
              </span>
              <span className="grid size-16 place-items-center border border-l-0 border-line bg-[#0b0a10]">
                <LogoMark className="size-8 [--brand:#5e17eb] [--logo-circle:#ffffff] [--logo-shadow:rgb(0_0_0/0.2)]" />
              </span>
            </div>
          </Feature>
          <Feature className="md:col-span-2" title="Channels, connected" body="Official sign-in. No passwords shared.">
            <div className="flex flex-wrap gap-1.5">
              {channels.map((c) => (
                <span key={c.id} className="grid size-9 place-items-center" style={{ background: c.color, color: c.ink }} title={c.name}>
                  {c.icon ? (
                    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-label={c.name} role="img">
                      <path d={c.icon.path} />
                    </svg>
                  ) : (
                    <span className="text-xs font-bold" aria-label={c.name}>
                      {c.mark}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </Feature>
        </div>
      </div>
    </section>
  );
}

function Feature({ title, body, className = "", children }: { title: string; body: string; className?: string; children: React.ReactNode }) {
  return (
    <article className={`flex flex-col justify-between gap-8 bg-background p-6 sm:p-8 ${className}`}>
      <div className="flex min-h-20 items-end">{children}</div>
      <div className="flex flex-col gap-1.5">
        <h3 className="font-semibold tracking-tight">{title}</h3>
        <p className="text-sm text-muted text-pretty">{body}</p>
      </div>
    </article>
  );
}

/* -------------------------------- use cases ------------------------------ */

const USE_CASES = [
  {
    industry: "Financial services",
    title: "Zero-trust access for regional banks: a practical playbook",
    audience: "CISOs and IT risk leads",
    tone: "Precise, regulator-aware",
  },
  {
    industry: "Healthcare and life sciences",
    title: "What the new interoperability rules mean for hospital IT budgets",
    audience: "CIOs at health systems",
    tone: "Plain-spoken, evidence-led",
  },
  {
    industry: "Enterprise software",
    title: "Retiring legacy VPN without stalling the business: a phased plan",
    audience: "Infrastructure and platform teams",
    tone: "Technical, pragmatic",
  },
  {
    industry: "Industrial and manufacturing",
    title: "Building the business case for predictive maintenance",
    audience: "Plant and operations directors",
    tone: "Commercial, numbers-first",
  },
];

function UseCases() {
  return (
    <section id="use-cases" className="scroll-mt-16 border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8">
        <SectionTitle eyebrow="Use cases" title="Built for long sales cycles." />
        <ul className="grid gap-6 md:grid-cols-2">
          {USE_CASES.map((u) => (
            <li key={u.title} className="flex flex-col gap-4 border border-line bg-background p-6 shadow-block-sm">
              <span className="text-xs font-medium text-accent">{u.industry}</span>
              <p className="text-lg leading-snug font-semibold tracking-tight text-balance">{u.title}</p>
              <dl className="mt-auto grid grid-cols-2 gap-4 border-t border-line pt-4 text-xs">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted">Audience</dt>
                  <dd className="font-medium">{u.audience}</dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted">Voice</dt>
                  <dd className="font-medium">{u.tone}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* -------------------------------- security ------------------------------- */

const TRUST = [
  { title: "Evidence, not guesses", body: "Brand rules you can trace to the source." },
  { title: "People approve", body: "Agents draft. Your team decides." },
  { title: "Credentials sealed", body: "Tokens encrypted with AES-256-GCM, server-side only." },
  { title: "Isolated by design", body: "Row-level security on every record." },
  { title: "Hardened fetching", body: "Private network addresses are always refused." },
  { title: "Official connections only", body: "OAuth only. No scraping." },
];

function Security() {
  return (
    <section id="security" className="scroll-mt-16 border-b border-line bg-[#0b0a10] text-white">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-6">
          <span className="text-sm font-medium text-blush">Security and control</span>
          <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Control stays with your team.</h2>
          <div className="flex items-end gap-1 text-white [--background:#0b0a10]">
            <Character role="editor" animated className="h-28 w-auto" />
            <Stack animated className="h-24 w-auto [--panel:#0b0a10]" />
          </div>
        </div>
        <ul className="grid gap-px border border-white/15 bg-white/15 sm:grid-cols-2">
          {TRUST.map((t) => (
            <li key={t.title} className="flex flex-col gap-2 bg-[#0b0a10] p-6">
              <span className="flex items-center gap-2 font-semibold tracking-tight">
                <span className="size-2 bg-brand" aria-hidden="true" />
                {t.title}
              </span>
              <p className="text-sm text-white/65 text-pretty">{t.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------------------------------- steps -------------------------------- */

const STEPS = [
  {
    title: "Connect your brand",
    body: "Add your website and profiles.",
    art: Stack,
  },
  {
    title: "Review the kit",
    body: "Check logos, colors, type and voice.",
    art: Density,
  },
  {
    title: "Brief the agents",
    body: "Give a topic. Edit as they write.",
    art: Orbits,
  },
];

function Steps() {
  return (
    <section id="how" className="scroll-mt-16 border-b border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-20 sm:px-8">
        <SectionTitle eyebrow="How it works" title="From website to reviewed draft." />
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-5 border border-line bg-background p-6 shadow-block-sm">
              <div className="flex items-center justify-between">
                <span className="grid size-8 place-items-center rounded-full bg-brand text-sm font-semibold text-white">{i + 1}</span>
                <step.art className="h-12 w-auto text-foreground" />
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-semibold tracking-tight">{step.title}</h3>
                <p className="text-sm text-muted text-pretty">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* --------------------------------- closing ------------------------------- */

function Closing() {
  return (
    <section className="relative overflow-hidden bg-[#0b0a10] text-white">
      <WaveField className="absolute inset-0 size-full opacity-60" />
      <div className="relative mx-auto flex max-w-6xl flex-col items-start gap-10 px-5 py-24 sm:px-8 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col items-start gap-6">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            One standard for your brand, everywhere it appears.
          </h2>
          <Link href="/login" className="btn btn-primary h-11 px-5 text-base whitespace-nowrap">
            Get started
          </Link>
        </div>
        <div className="flex items-end text-white [--background:#0b0a10]" aria-hidden="true">
          {(["reader", "planner", "writer", "illustrator", "closer"] as const).map((r, i) => (
            <Character key={r} role={r} animated delay={i * 0.3} className={`h-20 w-auto sm:h-24 ${i > 0 ? "-ml-5" : ""}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

function SectionTitle({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <span className="text-sm font-medium text-accent">{eyebrow}</span>
      <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {body && <p className="text-muted text-pretty">{body}</p>}
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-4 px-5 py-8 text-sm text-muted sm:px-8">
        <Logo />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="hover:text-foreground">
              {n.label}
            </a>
          ))}
        </nav>
        <span className="ml-auto">© 2026 Zensely</span>
        <Link href="/login" className="hover:text-foreground">
          Sign in
        </Link>
      </div>
    </footer>
  );
}
