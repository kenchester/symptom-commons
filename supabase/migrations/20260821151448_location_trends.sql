-- Milestone 6: location search -> aggregated symptom trends.
--
-- city/region/country were already captured structurally inside
-- location_snapshot (from Vercel's IP headers or the Mapbox override) -
-- these are generated columns derived from it, so they're queryable and
-- indexable without any reverse-geocoding or data migration, and stay
-- automatically in sync with location_snapshot going forward.
alter table public.daily_entries
  add column city text generated always as (location_snapshot ->> 'city') stored,
  add column region text generated always as (location_snapshot ->> 'region') stored,
  add column country text generated always as (location_snapshot ->> 'country') stored;

-- Serves the trends aggregation's equality-on-location + date-range
-- query. Substring search (search_locations below) can't use a plain
-- btree index anyway - a trigram index would be the move if/when
-- search volume justifies it.
create index daily_entries_location_date_idx
  on public.daily_entries (city, region, country, date);

-- Returns distinct (city, region, country) tuples with any matching
-- data - never individual entries, never counts. The k-anonymity floor
-- is enforced separately in get_location_trends, not here (per the
-- spec: search can surface any location with data; the floor gates the
-- breakdown once one is selected).
create function public.search_locations(p_query text)
returns table (city text, region text, country text, label text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct
    d.city,
    d.region,
    d.country,
    concat_ws(', ', nullif(d.city, ''), nullif(d.region, ''), nullif(d.country, '')) as label
  from public.daily_entries d
  where d.city ilike '%' || p_query || '%'
     or d.region ilike '%' || p_query || '%'
     or d.country ilike '%' || p_query || '%'
  order by label
  limit 20;
$$;

grant execute on function public.search_locations(text) to authenticated;

-- Aggregated trends for one location. Enforces the k-anonymity floor
-- (5 distinct reporting accounts) on the CURRENT period before any
-- breakdown is computed - if it's not met, no counts are returned at
-- all, not even the true small number. "Reporting accounts" counts any
-- entry (checkbox or text), matching the floor's purpose: enough
-- distinct households represented, not just enough symptom reports.
create function public.get_location_trends(
  p_city text,
  p_region text,
  p_country text,
  p_period_days integer default 7
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_current_start date := current_date - (p_period_days - 1);
  v_prior_start date := current_date - (2 * p_period_days - 1);
  v_prior_end date := current_date - p_period_days;
  v_current_accounts integer;
  v_tags jsonb;
begin
  select count(distinct b.account_id) into v_current_accounts
  from public.daily_entries d
  join public.household_boxes b on b.id = d.box_id
  where d.date between v_current_start and current_date
    and d.city is not distinct from p_city
    and d.region is not distinct from p_region
    and d.country is not distinct from p_country;

  if v_current_accounts < 5 then
    return jsonb_build_object('metFloor', false, 'periodDays', p_period_days);
  end if;

  select jsonb_agg(t order by t.current_count desc)
  into v_tags
  from (
    select
      cat.category,
      count(*) filter (where d.date between v_current_start and current_date) as current_count,
      count(*) filter (where d.date between v_prior_start and v_prior_end) as prior_count
    from public.daily_entries d
    cross join lateral jsonb_array_elements_text(d.parsed_tags -> 'categories') as cat(category)
    where d.date between v_prior_start and current_date
      and d.entry_type = 'text'
      and d.parsed_tags is not null
      and d.city is not distinct from p_city
      and d.region is not distinct from p_region
      and d.country is not distinct from p_country
    group by cat.category
  ) t;

  return jsonb_build_object(
    'metFloor', true,
    'periodDays', p_period_days,
    'distinctAccounts', v_current_accounts,
    'tags', coalesce(v_tags, '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_location_trends(text, text, text, integer) to authenticated;
