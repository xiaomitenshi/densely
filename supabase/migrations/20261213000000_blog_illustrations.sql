-- Applied to the `densely` Supabase project via the Supabase MCP (migration: blog_illustrations).
-- Illustrations for blog posts: generated after the post is saved (OpenAI
-- image model), stored in the public `blog-images` bucket under
-- <owner_id>/<post_id>/..., referenced from blog_posts.images.
alter table public.blog_posts
  add column images jsonb not null default '{}'::jsonb check (jsonb_typeof(images) = 'object'),
  add column images_status text not null default 'pending' check (images_status in ('pending', 'working', 'done', 'failed'));

-- Public read (published blog art; paths are unguessable). No select policy,
-- so the bucket can't be listed; uploads/deletes only inside your own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-images', 'blog-images', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Users can upload blog images to their own folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'blog-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own blog images"
on storage.objects for delete to authenticated
using (bucket_id = 'blog-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
