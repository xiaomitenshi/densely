-- Applied to the `densely` Supabase project via the Supabase MCP (migration: brand_identity_and_illustration_options).
-- Brand identity (managed on /brand): the logo shown on generated pages is the
-- one detected in the brand kit, an uploaded one, or none. The brand name is
-- businesses.name.
alter table public.businesses
  add column logo_mode text not null default 'detected' check (logo_mode in ('detected', 'custom', 'none')),
  add column logo_url text check (logo_url is null or (logo_url ~ '^https://' and char_length(logo_url) <= 1000)),
  add column logo_path text check (logo_path is null or char_length(logo_path) <= 300),
  add constraint businesses_custom_logo_has_url check (logo_mode <> 'custom' or logo_url is not null);

-- Illustration options chosen when generating (and changeable on redraw).
-- Keep in sync with lib/blog.ts#ILLUSTRATION_STYLES.
alter table public.blog_posts
  add column illustration_style text not null default 'flat' check (illustration_style in ('characters', 'characters_3d', 'flat', 'isometric', 'hand_drawn', 'abstract')),
  add column illustration_count smallint not null default 3 check (illustration_count between 0 and 8);

-- Uploaded logos: public (they appear on published pages), uploads/deletes
-- only inside your own folder, no listing. Uploaded from the browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "Users can upload brand assets to their own folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own brand assets"
on storage.objects for delete to authenticated
using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
