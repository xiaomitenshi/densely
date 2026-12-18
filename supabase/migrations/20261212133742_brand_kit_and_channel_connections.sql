-- Applied to the `densely` Supabase project via the Supabase MCP
-- (migration: brand_kit_and_channel_connections).

-- Brand kit: design read deterministically from the business's website by the
-- link-preview edge function ({ input, brand: true }). Written by the
-- extractBrandKit server action under the owner's RLS update policy.
alter table public.businesses
  add column brand_kit jsonb check (brand_kit is null or jsonb_typeof(brand_kit) = 'object'),
  add column brand_kit_at timestamptz;

-- Connected social accounts. Public profile data only; readable and deletable
-- by the owner. Rows are written by the `instagram` edge function with the
-- service role after the OAuth exchange, so there are no insert/update policies.
create table public.channel_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null check (platform in ('instagram')),
  external_id text not null check (char_length(external_id) between 1 and 64),
  username text not null check (char_length(username) between 1 and 64),
  name text check (name is null or char_length(name) <= 200),
  account_type text check (account_type is null or char_length(account_type) <= 40),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  followers_count integer,
  follows_count integer,
  media_count integer,
  connected_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  unique (owner_id, platform)
);

comment on table public.channel_connections is 'Social accounts a user connected via OAuth; profile data only (tokens live in channel_tokens).';

alter table public.channel_connections enable row level security;

create policy "Users can view their own connections"
on public.channel_connections for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can remove their own connections"
on public.channel_connections for delete to authenticated
using ((select auth.uid()) = owner_id);

-- Access tokens. RLS on with no policies and no grants: only the service role
-- (inside edge functions) can read or write them; never sent to browsers.
create table public.channel_tokens (
  connection_id uuid primary key references public.channel_connections (id) on delete cascade,
  access_token text not null,
  expires_at timestamptz,
  refreshed_at timestamptz not null default now()
);

comment on table public.channel_tokens is 'OAuth access tokens for channel_connections; service role only.';

alter table public.channel_tokens enable row level security;
revoke all on public.channel_tokens from anon, authenticated;
