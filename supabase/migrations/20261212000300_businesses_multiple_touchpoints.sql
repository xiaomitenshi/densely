-- Applied via the Supabase MCP (migration: businesses_multiple_touchpoints).
-- A business can have several touchpoints (website + social profiles).
-- Replaces the single `url` column. Table was empty when this ran.

create or replace function public.are_http_urls(urls text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(u ~* '^https?://' and char_length(u) <= 2048), true)
  from unnest(urls) as u
$$;

alter table public.businesses drop column url;
alter table public.businesses add column touchpoints text[] not null
  check (cardinality(touchpoints) between 1 and 10 and public.are_http_urls(touchpoints));
