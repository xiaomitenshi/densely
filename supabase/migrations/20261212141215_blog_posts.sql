-- Applied to the `densely` Supabase project via the Supabase MCP (migration: blog_posts).
-- Blog posts generated (OpenAI, server-side) in the business's brand voice.
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 200),
  title text not null check (char_length(title) between 1 and 200),
  description text not null check (char_length(description) <= 400),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  model text check (model is null or char_length(model) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.blog_posts is 'Blog posts generated for a business in its brand voice; content is structured JSON (sections and blocks).';

create index blog_posts_owner_created_idx on public.blog_posts (owner_id, created_at desc);

create trigger blog_posts_set_updated_at
before update on public.blog_posts
for each row execute function public.set_updated_at();

alter table public.blog_posts enable row level security;

create policy "Users can view their own posts"
on public.blog_posts for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create their own posts"
on public.blog_posts for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own posts"
on public.blog_posts for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own posts"
on public.blog_posts for delete to authenticated
using ((select auth.uid()) = owner_id);
