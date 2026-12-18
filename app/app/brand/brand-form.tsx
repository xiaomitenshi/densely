"use client";

import { Loader } from "@/components/brand/loader";
import { useActionState, useCallback, useMemo, useState } from "react";
import { MAX_BRAND_NAME, resolveLogo, type BrandLogos } from "@/lib/brand";
import type { BrandKit } from "@/lib/brand-kit";
import { brandPalettes, siteMode, type Mode } from "@/lib/palette";
import { ColorsPanel, ModeSwitch } from "./colors-panel";
import { FONT_ROLES, fontStack, type BrandFonts, type FontRole, type GoogleFont } from "@/lib/fonts";
import { saveBrand, type BrandState } from "./actions";
import { FontCard, FontSearch, FontStyles } from "./font-picker";
import { LockupEditor } from "./lockup-editor";
import { TypeControls } from "./type-controls";
import { LogoLibrary } from "./logo-library";
import { typeStyleObject, weightsFor, type BrandStyle, type TypeStyle } from "@/lib/brand-style";

/** The website's fonts per role (shown as "default"), with a Google Fonts entry when it is one. */
export type DefaultFonts = Record<FontRole, { label: string; stack: string; google: GoogleFont | null }>;

/**
 * The brand: name, logos for light and dark mode, the lockup, fonts and type
 * style, edited live in the brand's own colors. Everything is saved together.
 */
export function BrandForm({
  ownerId,
  initialName,
  initialLogos,
  detectedLogo,
  website,
  kit,
  initialFonts,
  defaultFonts,
  initialStyle,
  children,
}: {
  ownerId: string;
  initialName: string;
  initialLogos: BrandLogos;
  detectedLogo: string | null;
  website: string | null;
  kit: BrandKit | null;
  initialFonts: BrandFonts;
  defaultFonts: DefaultFonts;
  initialStyle: BrandStyle;
  /** Rendered under the form (the brand kit panel). */
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<BrandState, FormData>(saveBrand, undefined);
  const [name, setName] = useState(initialName);
  const [logos, setLogosState] = useState<BrandLogos>(initialLogos);
  const [savedPaths] = useState(() => initialLogos.items.map((i) => i.path));
  const [mode, setMode] = useState<Mode>("light");
  const [dirty, setDirty] = useState(false);
  const setLogos = (next: BrandLogos) => {
    setLogosState(next);
    setDirty(true);
  };
  const [fonts, setFonts] = useState<BrandFonts>(initialFonts);
  const setFont = useCallback((role: FontRole, font: GoogleFont | null) => {
    setFonts((prev) => {
      const next = { ...prev };
      if (font) next[role] = font;
      else delete next[role];
      return next;
    });
    setDirty(true);
  }, []);
  const onRole = useMemo(
    () =>
      Object.fromEntries(FONT_ROLES.map(({ id }) => [id, (f: GoogleFont | null) => setFont(id, f)])) as Record<
        FontRole,
        (f: GoogleFont | null) => void
      >,
    [setFont],
  );
  const [openRole, setOpenRole] = useState<FontRole | null>(null);
  const closeSearch = useCallback(() => setOpenRole(null), []);
  const defaultName = (role: FontRole) => {
    if (role === "name") return fonts.headings ? `${fonts.headings.family} (headings)` : (defaultFonts.headings.google?.family ?? "Same as headings");
    return defaultFonts[role].label.replace(/^From your website · /, "");
  };
  const stackFor = (role: FontRole) => {
    const f = fonts[role] ?? (role === "name" ? fonts.headings : undefined);
    if (f) return fontStack(f.family, f.category);
    return role === "name" && fonts.headings ? fontStack(fonts.headings.family, fonts.headings.category) : defaultFonts[role].stack;
  };

  const [style, setStyle] = useState<BrandStyle>(initialStyle);
  const setLockup = useCallback((lockup: BrandStyle["lockup"]) => {
    setStyle((s) => ({ ...s, lockup }));
    setDirty(true);
  }, []);
  const setType = (role: FontRole) => (patch: Partial<TypeStyle>) => {
    setStyle((s) => ({ ...s, type: { ...s.type, [role]: { ...s.type[role], ...patch } } }));
    setDirty(true);
  };
  const fontFor = (role: FontRole): GoogleFont | null =>
    fonts[role] ?? (role === "name" ? (fonts.headings ?? defaultFonts.headings.google) : defaultFonts[role].google) ?? null;
  const italicFamilies = (["name", "headings", "body"] as const).filter((r) => style.type[r].italic).map((r) => fontFor(r)?.family ?? "");

  const palettes = brandPalettes(kit, style.colors);
  const pal = palettes[mode];
  const logoRef = mode === "dark" && logos.dark !== "same" ? logos.dark : logos.light;
  const shown = resolveLogo(logoRef, logos, detectedLogo);
  const setColor = (m: Mode, key: "bg" | "text", value: string | null) => {
    setStyle((s) => ({ ...s, colors: { ...s.colors, [m]: { ...s.colors[m], [key]: value } } }));
    setDirty(true);
  };

  const sizeFrom = (role: "headings" | "body") => ({ fontFamily: stackFor(role), ...typeStyleObject(style.type[role]) });

  return (
    <div className="flex flex-col gap-6">
      <form
        action={(formData) => {
          setDirty(false); // "Saved" shows until the next change
          action(formData);
        }}
        className="flex flex-col gap-6">
        <input
          type="hidden"
          name="logos"
          value={JSON.stringify({ items: logos.items.map(({ path, name }) => ({ path, name })), light: logos.light, dark: logos.dark })}
        />
        <input type="hidden" name="fonts" value={JSON.stringify(fonts)} />
        <input type="hidden" name="style" value={JSON.stringify(style)} />
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border border-line bg-background px-3 py-2 shadow-block-sm">
          <nav aria-label="Brand sections" className="flex items-center gap-1 text-xs">
            {SECTIONS.map((sec) => (
              <a key={sec.id} href={`#${sec.id}`} className="px-2 py-1.5 text-muted hover:bg-surface hover:text-foreground">
                {sec.label}
              </a>
            ))}
          </nav>
          <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
          <ModeSwitch mode={mode} onMode={setMode} />
          <div className="ml-auto flex items-center gap-3">
            <span role="status" className="text-xs">
              {state?.error ? (
                state.error
              ) : state?.saved && !dirty ? (
                <span className="text-muted">Saved. Your blog posts use it now.</span>
              ) : dirty ? (
                <span className="text-muted">Unsaved changes</span>
              ) : null}
            </span>
            <button className="btn btn-primary h-8 px-4 text-sm" disabled={pending || (!dirty && !state?.error)}>
              {pending ? (
                <>
                  <Loader className="text-[9px]" /> Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </div>
        <FontStyles fonts={[fontFor("name"), fontFor("headings"), fontFor("body")]} italic={italicFamilies} />

        <Panel
          id="logo"
          title="Name and logo"
          text="Pick a logo for light and dark mode, then arrange it with your name. This sits at the top of every page Zensely makes.">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="brand-name" className="label">
                Brand name
              </label>
              <input
                id="brand-name"
                name="name"
                className="field max-w-md"
                required
                maxLength={MAX_BRAND_NAME}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
              />
            </div>

            <LogoLibrary
              ownerId={ownerId}
              logos={logos}
              savedPaths={savedPaths}
              mode={mode}
              detectedLogo={detectedLogo}
              website={website}
              thumbBg={pal.bg}
              onChange={setLogos}
            />

            <div className="flex flex-col gap-1.5">
              <span className="label">Arrange</span>
              <LockupEditor
                logo={shown}
                name={name}
                nameStack={stackFor("name")}
                nameType={style.type.name}
                weights={weightsFor(fontFor("name"))}
                ital={!!fontFor("name")?.ital}
                lockup={style.lockup}
                colors={pal}
                onLockup={setLockup}
                onNameType={setType("name")}
              />
            </div>
          </div>
        </Panel>

        <Panel id="colors" title="Colors" text="Pages follow the reader's light or dark setting. Change either palette; text is kept readable.">
          <ColorsPanel palettes={palettes} overrides={style.colors} site={siteMode(kit)} mode={mode} onMode={setMode} onColor={setColor} />
        </Panel>

        <Panel id="fonts" title="Fonts" text="Your website's fonts by default, or any Google Font, with weight and italic.">
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {FONT_ROLES.map((role) => (
                <FontCard
                  key={role.id}
                  label={role.label}
                  value={fonts[role.id] ?? null}
                  defaultLabel={defaultName(role.id)}
                  stack={stackFor(role.id)}
                  sampleStyle={typeStyleObject({ ...style.type[role.id], case: "none" })}
                  open={openRole === role.id}
                  onToggle={() => setOpenRole((r) => (r === role.id ? null : role.id))}
                  controls="font-search">
                  {role.id === "name" ? (
                    <p className="text-[11px] text-muted">Weight, italic, case and spacing are set under Arrange, above.</p>
                  ) : (
                    <TypeControls
                      value={style.type[role.id]}
                      onChange={setType(role.id)}
                      weights={weightsFor(fontFor(role.id))}
                      ital={!!fontFor(role.id)?.ital}
                      label={role.label}
                      compact
                    />
                  )}
                </FontCard>
              ))}
            </div>
            {openRole && (
              <FontSearch
                key={openRole}
                id="font-search"
                label={FONT_ROLES.find((r) => r.id === openRole)!.label}
                value={fonts[openRole] ?? null}
                onChange={onRole[openRole]}
                onClose={closeSearch}
              />
            )}
            <div className="flex flex-col gap-2 border border-line px-5 py-5" style={{ background: pal.bg, color: pal.text }} aria-label="Sample">
              <span className="text-2xl leading-tight" style={sizeFrom("headings")}>
                A headline in your brand
              </span>
              <span className="max-w-prose text-sm leading-relaxed opacity-80" style={sizeFrom("body")}>
                Body text looks like this. It carries most of what you publish, so it should be easy to read.
              </span>
            </div>
          </div>
        </Panel>
      </form>
      <div id="brand-kit" className="scroll-mt-16">
        {children}
      </div>
    </div>
  );
}

const SECTIONS = [
  { id: "logo", label: "Logo" },
  { id: "colors", label: "Colors" },
  { id: "fonts", label: "Fonts" },
  { id: "brand-kit", label: "Brand kit" },
];

function Panel({ id, title, text, children }: { id: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-16 flex-col border border-line bg-background" aria-labelledby={`${id}-title`}>
      <header className="border-b border-line px-4 py-3">
        <h2 id={`${id}-title`} className="text-sm font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-xs text-muted">{text}</p>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
