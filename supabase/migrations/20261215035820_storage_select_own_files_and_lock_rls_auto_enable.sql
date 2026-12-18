-- Storage deletes (supabase.storage.remove) only remove rows the user can also
-- SELECT; without these, every cleanup silently deleted nothing. Scoped to the
-- user's own folder, so it lists nothing of anyone else's.
create policy "Users can read their own blog images"
  on storage.objects for select to authenticated
  using (bucket_id = 'blog-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can read their own brand assets"
  on storage.objects for select to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- An event-trigger function: it runs on DDL, never through the API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
