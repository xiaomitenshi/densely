-- Logo library + per-mode choice (lib/brand.ts#parseBrandLogos):
-- { items: [{ path, url, name }], light: "detected" | "none" | <path>, dark: "same" | "detected" | "none" | <path> }.
-- Files live in the brand-assets bucket under the owner's folder. logo_mode/logo_url/logo_path
-- are kept in step with the light-mode choice for older readers.
alter table public.businesses
  add column if not exists brand_logos jsonb not null default '{}'::jsonb;
alter table public.businesses drop constraint if exists businesses_brand_logos_check;
alter table public.businesses
  add constraint businesses_brand_logos_check
  check (jsonb_typeof(brand_logos) = 'object' and pg_column_size(brand_logos) < 8000);
