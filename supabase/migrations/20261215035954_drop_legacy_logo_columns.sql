-- Replaced by businesses.brand_logos (a library with light/dark choices).
alter table public.businesses
  drop column logo_mode,
  drop column logo_url,
  drop column logo_path;
