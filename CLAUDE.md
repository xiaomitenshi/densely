# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm run dev`: dev server at http://localhost:3000. It also rewrites the managed blocks in `AGENTS.md`, so commit those changes rather than reverting them.
- `npm run build`: production build. It is also the type check, since `tsconfig.json` has `noEmit`.
- `npm run lint`: ESLint 10 flat config (`eslint.config.mjs`: `next/core-web-vitals` + `next/typescript`).
- No test framework is set up yet.

## Stack and project state

This is a fresh `create-next-app` scaffold (one commit). The only source is `app/layout.tsx`, `app/page.tsx` and `app/globals.css`.

- **Next.js 16.5 (App Router only), React 19.3, TypeScript strict.** APIs differ from older Next.js, so check `node_modules/next/dist/docs/` (`app/`, `architecture/`, `index.md`, `llms.txt`) before writing Next-specific code.
- **`next.config.ts` flags that change how code should be written:**
  - `cacheComponents: true`: Cache Components / PPR model. Dynamic data access must sit inside `<Suspense>` or be marked cacheable (`"use cache"`). Read the docs before adding data fetching.
  - `partialPrefetching: true`
  - `experimental.agentFeedback: true`: this is where the feedback-reporting pass in `AGENTS.md` comes from.
- **Tailwind CSS v4** runs through the `@tailwindcss/turbopack` loader in `turbopack.rules`. No PostCSS config and no `tailwind.config.*`. Theme tokens live in `app/globals.css` via `@theme inline` (`--color-background`, `--color-foreground`, `--font-sans` = Inter via `next/font`). Dark mode uses `prefers-color-scheme`.
- **Typed route props:** the global `LayoutProps<"/">` / `PageProps` helpers are generated into `.next/types`, so run `dev` or `build` once if they show up as missing.
- **Path alias:** `@/*` maps to the repo root.

## Auth (Supabase)

Supabase project `densely` (ref `farugukoajinwwoxltty`). Env vars are in `.env.local`, which is gitignored: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The setup uses `@supabase/ssr` with cookie sessions:

- `lib/supabase/server.ts` (Server Components / actions / route handlers) and `lib/supabase/client.ts` (Client Components). Create a new client per request.
- `proxy.ts` → `lib/supabase/proxy.ts#updateSession` refreshes the session via `getClaims()` on every request and redirects signed-out users to `/login`. Only `/login` and `/auth/*` are public (`PUBLIC_PATHS`).
- `app/auth/confirm/route.ts` is the target of auth email links.
- On the server, use `supabase.auth.getClaims()`, not `getSession()`, to trust the user's identity. Components that read the user touch cookies, so with `cacheComponents` they must sit inside `<Suspense>` (see `app/page.tsx`).

## Data & onboarding

Zensely is marketing software. Schema changes are applied to the Supabase project through the Supabase MCP (`apply_migration`), and a copy of each migration is kept in `supabase/migrations/`. After any schema change, regenerate `lib/supabase/database.types.ts`; both Supabase clients are typed with it.

- `public.businesses`: one row per user (`owner_id` unique, defaults to `auth.uid()`). It holds the business (`name`, plus `touchpoints text[]`: 1–10 http(s) links, each a website or social profile) and customer info. A row exists only once onboarding is complete, so **a missing row means "not onboarded yet"**. RLS lets users select, insert and update only their own row. Allowed values are enforced by check constraints that mirror `lib/onboarding/options.ts`, so keep the two in sync.
- **Edge Function `link-preview`** (source in `supabase/functions/link-preview/index.ts`, deployed with the Supabase MCP `deploy_edge_function`, `verify_jwt: true`). It takes any typed link, normalizes it, detects the social platform and handle, and returns Open Graph preview data plus `signals` (language, countries from ccTLD/locale/JSON-LD, worldwide wording, JSON-LD types, storefront markers, B2B/B2C/C2C wording counts; for social profiles only the bio is used). It has an SSRF guard (no private/loopback addresses at any redirect hop), a 6s timeout and a 512 KB read cap, and it drops social login-wall pages. Instagram always, and LinkedIn often (personal profiles, plus throttling of cloud IPs), refuse unauthenticated reads. The UI shows a handle-based profile card for those. Don't work around this by spoofing browser or crawler user agents; richer data needs an official API (for example Instagram Graph API Business Discovery). `normalizeLink()` in `lib/onboarding/options.ts` mirrors its input parsing, so keep the two in sync. The client calls it via `supabase.functions.invoke` in `app/onboarding/link-preview.tsx` (debounced live card). `supabase/functions` is excluded from the app's `tsconfig.json` because it's Deno code.
- `lib/business.ts#getBusiness()` reads the current user's row (per-request `cache`). `app/page.tsx` renders `<OnboardingModal>` when it returns null.
- Signed-in pages live in the `app/(app)/` route group, whose layout is the shell: sidebar plus mobile tabs, with `app/_dashboard/nav.tsx` highlighting the current route. Once onboarded, `/` is the dashboard. `/channels` lists the major social platforms from `lib/channels.ts` as a logo grid. The official marks and brand colors come from the `simple-icons` package (CC0); keep it imported only in server components so it doesn't enter the client bundle. LinkedIn isn't in Simple Icons, so it shows a monogram until an official asset is added. Platforms matching the business's touchpoints are listed first. "Set up popular platforms" (`app/_dashboard/setup-popular.tsx`) is a guided flow, not automation: no platform has an account-creation API, and automated sign-ups break their terms. It links each official sign-up page, suggests one handle and bio for every platform, and saves the pasted profile link as a touchpoint via `app/(app)/channels/actions.ts#addTouchpoint`. Account connections are OAuth per platform (`lib/channels/providers`, `GET /api/channels/[platform]/connect` and `callback`). Instagram uses the Instagram API with Instagram Login. Credentials are encrypted into `channel_tokens` and never selected for the client. A channel without its server credentials shows "Needs setup". See `docs/channels-setup.md`. UI pieces live in `app/_dashboard/` (private folder, not a route). `sidebar.tsx` marks unbuilt sections "Soon" as non-links. `dashboard.tsx` shows only the business's own data; features that don't exist yet (channels, campaigns, analytics) get empty states, never placeholder numbers. Shared pieces: `components/ui/tag.tsx` (`Tag`, `GOAL_COLORS`) and `components/brand/customer-type-glyph.tsx`.
- `app/onboarding/onboarding-modal.tsx`: a two-step native `<dialog>` that can't be dismissed. Step 1 takes a list of touchpoints, each with its own live preview. Step 2 starts from `lib/onboarding/suggest.ts#suggestFromTouchpoints`, which turns those previews' signals into suggested answers. A suggested field shows a "Suggested" tag and displays the suggestion until the user edits it, after which it is never overwritten. The suggestions are derived values, not state copied in. Client-side validation runs per step with the shared validators; `app/onboarding/actions.ts#completeOnboarding` re-validates, inserts, then calls `refresh()` (from `next/cache`) so the modal unmounts.

## Brand / design language

The product is branded **Zensely**. The repo, npm package and Supabase project are still named `densely`, so use "Zensely" in all user-facing text.

Derived from the mark (`public/favicon.svg` = white circle for dark backgrounds, `public/faviconblack.svg` = pink circle for light ones; wired up as scheme-aware icons in `app/layout.tsx`). The full rationale is at the top of `app/globals.css`.

- **Squares are structure** (buttons, inputs, panels): sharp corners, no `rounded-*`. **Circles are people and identity** (avatars, status dots, accents): `rounded-full`.
- **Depth is a flat offset block, down-left**: `shadow-block-sm` / `shadow-block` / `shadow-block-lg`. Never blurred shadows or gradients.
- **Colors**: use the tokens (`bg-brand` violet `#5e17eb`, `bg-blush` pink `#ff66c4`, `text-muted`, `border-line`, `bg-surface`, `text-accent`). Don't use pink text on light backgrounds; `text-accent` swaps violet→pink in dark mode for contrast.
- **Tone is calm, enterprise.** 1px borders, sentence-case labels, `font-semibold tracking-tight` headings, no hover lift. The brand primitives (block shadow, pink dot on a card corner, violet) act as accents, not decoration everywhere. Keep copy minimal.
- **Shared classes**: `.btn` + `.btn-primary` / `.btn-secondary`, `.field`, `.label` (in `globals.css`). Use `components/ui/select.tsx` instead of a native `<select>`. Its list opens in the top layer (Popover API), so it isn't clipped inside dialogs or scroll areas, and it's keyboard-accessible. The wordmark is lowercase "zensely." (with the period).
- **Brand components**: `components/brand/logo.tsx` (`Logo`, `LogoMark`, both theme-aware via CSS vars) and `components/brand/illustrations.tsx` (generated SVG illustrations `Orbits`, `Stack`, `Density`, each with an optional CSS-only `animated` loop; neutrals use `currentColor`, so set the text color on the parent) and `components/brand/wave-field.tsx` (the animated canvas wave field). All motion respects `prefers-reduced-motion`. The login page shows them as a bento on an always-dark panel.
