-- Brand fonts chosen on /brand: { name?, headings?, body? }, each a Google
-- Fonts family ({ family, category, axis }). A missing role means "use the
-- font read from the website" (brand kit). Validated by lib/fonts.ts#parseBrandFonts.
alter table public.businesses
  add column if not exists brand_fonts jsonb not null default '{}'::jsonb;

alter table public.businesses
  drop constraint if exists businesses_brand_fonts_check;
alter table public.businesses
  add constraint businesses_brand_fonts_check
  check (jsonb_typeof(brand_fonts) = 'object' and pg_column_size(brand_fonts) < 4000);

-- SVG logos. Files are checked on save (no scripts, event handlers or
-- external references; see app/(app)/brand/actions.ts) and only ever shown via <img>.
update storage.buckets
  set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  where id = 'brand-assets';
