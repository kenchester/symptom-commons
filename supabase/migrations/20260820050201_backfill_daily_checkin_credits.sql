-- One-time backfill: credit daily_checkin for qualifying daily_entries
-- rows that predate the crediting trigger (added in the previous
-- migration). Uses the identical qualification rule, so it's exactly
-- what the trigger would have done had it existed at insert time.
insert into public.token_ledger (account_id, date, amount, reason)
select distinct on (b.account_id, d.date)
  b.account_id, d.date, 7, 'daily_checkin'
from public.daily_entries d
join public.household_boxes b on b.id = d.box_id
where (
  d.entry_type = 'no_symptoms'
  or (d.entry_type = 'text' and coalesce(btrim(d.text_content), '') <> '')
)
order by b.account_id, d.date
on conflict (account_id, date) where (reason = 'daily_checkin') do nothing;
