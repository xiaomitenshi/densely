-- Applied to the `densely` Supabase project via the Supabase MCP (migration: create_businesses).
-- One business per user, written when onboarding completes.
-- Row existence means "onboarded".
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,

  -- business details
  name text not null check (char_length(name) between 1 and 120),
  website text check (website is null or char_length(website) <= 255),
  industry text not null check (industry in (
    'ecommerce', 'saas', 'agency', 'professional_services', 'healthcare', 'education',
    'finance', 'hospitality', 'real_estate', 'retail', 'nonprofit', 'other'
  )),
  team_size text not null check (team_size in ('1-10', '11-50', '51-200', '201-1000', '1000+')),

  -- customer info
  customer_type text not null check (customer_type in ('b2b', 'b2c', 'both')),
  ideal_customer text not null check (char_length(ideal_customer) between 1 and 1000),
  customer_regions text[] not null default '{}' check (
    customer_regions <@ array['north_america', 'europe', 'asia_pacific', 'latin_america', 'middle_east_africa', 'global']
  ),
  customer_base text check (customer_base is null or customer_base in ('starting', 'under_100', '100_1k', '1k_10k', '10k_plus')),
  marketing_goals text[] not null default '{}' check (
    marketing_goals <@ array['awareness', 'leads', 'retention', 'sales', 'engagement', 'launch']
  ),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.businesses is 'Business profile captured during onboarding; one per user.';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger businesses_set_updated_at
before update on public.businesses
for each row execute function public.set_updated_at();

alter table public.businesses enable row level security;

create policy "Users can view their own business"
on public.businesses for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create their own business"
on public.businesses for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own business"
on public.businesses for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

grant select, insert, update on public.businesses to authenticated;
revoke all on public.businesses from anon;
