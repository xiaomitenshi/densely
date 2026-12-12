-- Applied via the Supabase MCP (migration: businesses_customer_type_c2c).
-- Allow consumer-to-consumer (marketplaces, creators) as a customer type.
alter table public.businesses drop constraint businesses_customer_type_check;
alter table public.businesses add constraint businesses_customer_type_check
  check (customer_type in ('b2b', 'b2c', 'c2c', 'both'));
