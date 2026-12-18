import { parseBrandKit, type BrandKit } from "@/lib/brand-kit";
import { websiteFromTouchpoints } from "@/lib/channels";
import type { Tables } from "@/lib/supabase/database.types";
import { brandIdentity } from "@/lib/brand";
import { parseBrandFonts } from "@/lib/fonts";
import { openAIConfigured } from "@/lib/openai";
import { BuildWithAI, FirstBrandKitRead, RereadBrandKit } from "./brand-kit-action";

const GENERIC: Record<BrandKit["fonts"][number]["category"], string> = {
  serif: "serif",
  sans: "sans-serif",
  mono: "monospace",
  display: "sans-serif",
  system: "system-ui",
};

const ROLE_LABEL = { headings: "Headings", body: "Body", code: "Code" } as const;
const CATEGORY_LABEL = { serif: "serif", sans: "sans-serif", mono: "monospace", display: "display", system: "system font" } as const;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/**
 * The brand's design language, read by fixed rules from its website's code
 * (no AI); every trait shows the evidence it came from.
 */
export function BrandKitPanel({ business }: { business: Tables<"businesses"> }) {
  const kit = parseBrandKit(business.brand_kit);
  const website = websiteFromTouchpoints(business.touchpoints);
  const ai = openAIConfigured();
  const basis = aiBasis(business, kit);

  return (
    <section className="border border-line bg-background" aria-labelledby="brand-kit-title">
      <header className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2">
        <h2 id="brand-kit-title" className="text-sm font-semibold tracking-tight">
          Brand kit
        </h2>
        {kit && (
          <span className="text-xs text-muted">
            {kit.origin === "ai" ? (
              "built with AI"
            ) : (
              <>
                from{" "}
                <a href={kit.source} target="_blank" rel="noreferrer" className="hover:underline">
                  {host(kit.source)}
                </a>
              </>
            )}{" "}
            · {new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(kit.analyzedAt))}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {kit && ai && <BuildWithAI basis={basis} compact />}
          {kit && website && <RereadBrandKit />}
        </div>
      </header>
      {kit ? (
        <Kit kit={kit} />
      ) : website ? (
        <FirstBrandKitRead host={host(website)} basis={basis} />
      ) : (
        <div className="flex flex-col items-center gap-6 px-6 py-10 text-center">
          {ai ? (
            <BuildWithAI basis={basis} intro="No website to read yet" />
          ) : (
            <p className="text-sm text-muted">Add your website as a touchpoint and we&apos;ll read its colors, type, shapes and voice here.</p>
          )}
        </div>
      )}
    </section>
  );
}

function Kit({ kit }: { kit: BrandKit }) {
  const headline = kit.traits.slice(0, 3).map((t) => t.label);
  const brandColors = kit.colors.filter((c) => c.role === "primary" || c.role === "secondary" || c.role === "accent");
  const baseColors = kit.colors.filter((c) => c.role === "background" || c.role === "text");
  const radius = kit.shape.radius === null ? null : Math.min(kit.shape.radius, 24);
  const voiceText = kit.origin === "ai" ? "Voice is set by the traits above." : "Not enough text on the page to read the voice.";

  return (
    <div className="flex flex-col">
      {headline.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4">
          <p className="text-xl font-semibold tracking-tight">{headline.join(" · ")}</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {kit.traits.map((t) => (
              <li key={t.label} className="flex gap-2">
                <span className="w-32 shrink-0 font-medium">{t.label}</span>
                <span className="min-w-0 text-muted">{t.evidence}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
        <Cell title="Colors">
          {kit.colors.length === 0 ? (
            <Empty>No colors found in the styles.</Empty>
          ) : (
            <div className="flex flex-col gap-3">
              <Swatches colors={brandColors} />
              {baseColors.length > 0 && <Swatches colors={baseColors} small />}
            </div>
          )}
        </Cell>

        <Cell title="Type">
          {/* One sheet per family, so a font that isn't on Google Fonts can't break the others. */}
          {kit.fonts.map((f) => (
            <link
              key={`css-${f.family}`}
              rel="stylesheet"
              href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, "+")}&display=swap`}
            />
          ))}
          {kit.fonts.length === 0 ? (
            <Empty>No custom fonts found.</Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {kit.fonts.map((f) => (
                <li key={`${f.role}-${f.family}`} className="flex items-center gap-3">
                  {/* Shown in the font when it's installed; otherwise in its generic family. */}
                  <span
                    className="grid size-10 shrink-0 place-items-center border border-line text-lg"
                    style={{ fontFamily: `"${f.family}", ${GENERIC[f.category]}` }}
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{f.family}</span>
                    <span className="block text-xs text-muted">
                      {ROLE_LABEL[f.role]} · {CATEGORY_LABEL[f.category]}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cell>

        <Cell title="Shape & depth">
          <div className="flex items-center gap-4">
            {/* A deliberate exception to Zensely's square corners: this previews the brand's. */}
            <span
              className="size-12 shrink-0 border-2 border-foreground"
              style={{ borderRadius: radius === null ? undefined : `${radius}px` }}
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-medium">{kit.shape.label ? `${kit.shape.label[0].toUpperCase()}${kit.shape.label.slice(1)} corners` : "Corners unknown"}</p>
              <p className="text-xs text-muted">
                {kit.shape.radius === null ? "No corner radius set" : `Median ${kit.shape.radius}px`}
                {kit.shape.pillShare > 0 && ` · ${Math.round(kit.shape.pillShare * 100)}% pills`}
              </p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
            <Fact label="Soft shadows" value={kit.depth.softShadows} />
            <Fact label="Hard shadows" value={kit.depth.hardShadows} />
            <Fact label="Gradients" value={kit.depth.gradients} />
          </dl>
        </Cell>

        <Cell title="Voice">
          {kit.voice ? (
            <dl className="grid grid-cols-2 gap-x-2 gap-y-3 text-xs">
              <Fact label="Words / sentence" value={kit.voice.avgSentence} />
              <Fact label="Exclamations" value={`${Math.round(kit.voice.exclaimRate * 100)}%`} />
              <Fact label={'"You" / 100 words'} value={kit.voice.youPer100} />
              <Fact label={'"We" / 100 words'} value={kit.voice.wePer100} />
            </dl>
          ) : (
            <Empty>{voiceText}</Empty>
          )}
        </Cell>
      </div>

      <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
        {kit.origin === "ai" ? (
          <>Built by AI from {list(kit.basis ?? ["your business profile"])}. Theme: {kit.theme ?? "unknown"}.</>
        ) : (
          <>
            Read from the site&apos;s styles and copy with fixed rules, no AI. Theme: {kit.theme ?? "unknown"} · {kit.stylesheets} stylesheet
            {kit.stylesheets === 1 ? "" : "s"}.
          </>
        )}
      </p>
    </div>
  );
}

function Cell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 bg-background p-4">
      <h3 className="text-xs font-medium text-muted">{title}</h3>
      {children}
    </div>
  );
}

function Swatches({ colors, small }: { colors: BrandKit["colors"]; small?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-3">
      {colors.map((c) => (
        <li key={`${c.role}-${c.hex}`} className="flex flex-col gap-1">
          <span
            className={`${small ? "h-6 w-12" : "size-12"} ring-1 ring-line ring-inset`}
            style={{ backgroundColor: c.hex }}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] select-all">{c.hex}</span>
          <span className="text-[11px] text-muted">{c.role[0].toUpperCase() + c.role.slice(1)}</span>
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** What an AI build would use, in words: "your logo, fonts and business profile". */
function aiBasis(business: Tables<"businesses">, kit: BrandKit | null) {
  const parts: string[] = [];
  if (brandIdentity(business).logo) parts.push("logo");
  if (Object.keys(parseBrandFonts(business.brand_fonts)).length || kit?.fonts.length) parts.push("fonts");
  if (kit?.colors.length && kit.origin !== "ai") parts.push("website colors");
  parts.push("business profile");
  return `your ${list(parts)}`;
}
