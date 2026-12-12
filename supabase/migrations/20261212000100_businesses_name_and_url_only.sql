-- Applied via the Supabase MCP (migration: businesses_name_and_url_only).
-- Business step is now just a name and one link (website or social profile).
-- Table was empty when this ran.
alter table public.businesses drop column industry;
alter table public.businesses drop column team_size;
alter table public.businesses rename column website to url;
alter table public.businesses drop constraint if exists businesses_website_check;
alter table public.businesses alter column url set not null;
alter table public.businesses add constraint businesses_url_check
  check (char_length(url) between 1 and 2048 and url ~* '^https?://');
