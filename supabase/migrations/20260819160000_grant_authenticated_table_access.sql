-- Tables created via CLI migration don't automatically pick up the
-- authenticated/anon grants that Supabase's dashboard-created tables
-- get by default. RLS policies alone don't grant access — the role
-- also needs baseline table privileges for Postgres to evaluate them.
-- These tables are never meant to be readable by anon (unauthenticated).
grant usage on schema public to authenticated;

grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.household_boxes to authenticated;
grant select, insert, update, delete on public.daily_entries to authenticated;
