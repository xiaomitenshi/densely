-- Applied to the `densely` Supabase project via the Supabase MCP (migration: channel_connection_grants).
-- Channel connections for the OAuth flow in lib/channels. The tables were
-- created by 20261212000400_brand_kit_and_channel_connections; the
-- create-if-not-exists below only matters on a fresh database. On the existing
-- one this widens the platform check (other providers) and tightens grants.
--
-- channel_connections is profile data the signed-in user can read and delete.
-- Rows are written only by the server (service role) after a real OAuth
-- exchange, so users get no insert/update.
-- channel_tokens holds the credential ciphertext and is service_role only.

create table if not exists public.channel_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null,
  external_id text not null,
  username text not null,
  name text,
  account_type text,
  avatar_url text,
  followers_count integer,
  follows_count integer,
  media_count integer,
  connected_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  unique (owner_id, platform)
);

create table if not exists public.channel_tokens (
  connection_id uuid primary key references public.channel_connections (id) on delete cascade,
  access_token text not null,
  expires_at timestamptz,
  refreshed_at timestamptz not null default now()
);

comment on table public.channel_connections is
  'Social accounts a user connected via OAuth. Profile columns only; credentials live in channel_tokens.';

comment on table public.channel_tokens is
  'OAuth credentials for channel_connections. Service role only. access_token is ciphertext, not a raw token.';

comment on column public.channel_tokens.access_token is
  'AES-256-GCM payload (v1.iv.ciphertext.tag) of a JSON credential. Do not grant this column or table to anon or authenticated.';

-- Keep these lists aligned with the channel ids in lib/channels/index.ts.
alter table public.channel_connections drop constraint if exists channel_connections_platform_check;
alter table public.channel_connections add constraint channel_connections_platform_check
  check (platform in (
    'instagram', 'x', 'facebook', 'tiktok', 'youtube', 'linkedin',
    'threads', 'pinterest', 'reddit', 'bluesky', 'mastodon', 'tumblr',
    'snapchat', 'twitch', 'whatsapp', 'telegram', 'discord', 'line',
    'kakaotalk', 'wechat', 'weibo', 'xiaohongshu'
  ));

alter table public.channel_connections drop constraint if exists channel_connections_external_id_check;
alter table public.channel_connections add constraint channel_connections_external_id_check
  check (char_length(external_id) between 1 and 255);

alter table public.channel_connections drop constraint if exists channel_connections_username_check;
alter table public.channel_connections add constraint channel_connections_username_check
  check (char_length(username) between 1 and 64);

alter table public.channel_connections drop constraint if exists channel_connections_name_check;
alter table public.channel_connections add constraint channel_connections_name_check
  check (name is null or char_length(name) <= 200);

alter table public.channel_connections drop constraint if exists channel_connections_account_type_check;
alter table public.channel_connections add constraint channel_connections_account_type_check
  check (account_type is null or char_length(account_type) <= 40);

alter table public.channel_connections drop constraint if exists channel_connections_avatar_url_check;
alter table public.channel_connections add constraint channel_connections_avatar_url_check
  check (avatar_url is null or char_length(avatar_url) <= 2048);

alter table public.channel_connections enable row level security;
alter table public.channel_tokens enable row level security;

drop policy if exists "Users can view their own connections" on public.channel_connections;
create policy "Users can view their own connections"
on public.channel_connections for select to authenticated
using ((select auth.uid()) = owner_id);

-- Writes come only from the server (service role); drop any user write policies.
drop policy if exists "Users can add their own connections" on public.channel_connections;
drop policy if exists "Users can update their own connections" on public.channel_connections;

drop policy if exists "Users can remove their own connections" on public.channel_connections;
create policy "Users can remove their own connections"
on public.channel_connections for delete to authenticated
using ((select auth.uid()) = owner_id);

-- No policies on channel_tokens. With RLS on and no policy, anon and
-- authenticated cannot read rows even if a grant is added later. service_role
-- bypasses RLS and is the only role granted access.

revoke all on table public.channel_connections from public, anon, authenticated;
grant select, delete on table public.channel_connections to authenticated;
grant select, insert, update, delete on table public.channel_connections to service_role;

revoke all on table public.channel_tokens from public, anon, authenticated;
grant select, insert, update, delete on table public.channel_tokens to service_role;
