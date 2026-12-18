-- Logo lockup and type styling chosen on /brand (lib/brand-style.ts#parseBrandStyle):
-- { lockup: { layout, logoHeight, gap, nameSize }, type: { name, headings, body } }.
alter table public.businesses
  add column if not exists brand_style jsonb not null default '{}'::jsonb;
alter table public.businesses drop constraint if exists businesses_brand_style_check;
alter table public.businesses
  add constraint businesses_brand_style_check
  check (jsonb_typeof(brand_style) = 'object' and pg_column_size(brand_style) < 4000);
