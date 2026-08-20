-- Milestone 3: token ledger, wallet code, peer transfer.
-- No wallets table (per the build order for this milestone) — balance
-- is always a live sum over token_ledger. No QR — that's bundled with
-- merchant redemption later.

-- wallet_code -----------------------------------------------------------
-- Short human-friendly code shared for transfers, distinct from the
-- internal account UUID. Excludes visually ambiguous characters
-- (0/O, 1/I/L).
create function public.generate_wallet_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..8 loop
    result := result || substr(chars, (floor(random() * length(chars)) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

alter table public.accounts add column wallet_code text;

do $$
declare
  r record;
  v_code text;
begin
  for r in select id from public.accounts where wallet_code is null loop
    loop
      v_code := public.generate_wallet_code();
      exit when not exists (select 1 from public.accounts where wallet_code = v_code);
    end loop;
    update public.accounts set wallet_code = v_code where id = r.id;
  end loop;
end $$;

alter table public.accounts alter column wallet_code set not null;
alter table public.accounts add constraint accounts_wallet_code_key unique (wallet_code);

-- New signups also get a wallet code.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  loop
    v_code := public.generate_wallet_code();
    exit when not exists (select 1 from public.accounts where wallet_code = v_code);
  end loop;

  insert into public.accounts (id, email, wallet_code)
  values (new.id, new.email, v_code);
  return new;
end;
$$;

-- token_ledger ------------------------------------------------------------
create table public.token_ledger (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  date date not null,
  amount integer not null,
  reason text not null check (reason in ('daily_checkin', 'sent', 'received')),
  counterparty_account_id uuid references public.accounts (id),
  created_at timestamptz not null default now(),
  constraint token_ledger_amount_sign check (
    (reason = 'sent' and amount < 0)
    or (reason in ('daily_checkin', 'received') and amount > 0)
  )
);

comment on table public.token_ledger is
  'Append-only. Balance is always a live sum, never denormalized. Writes only via SECURITY DEFINER functions (the daily-checkin trigger and transfer_tokens) — authenticated has SELECT only, no direct INSERT/UPDATE/DELETE grant.';

-- An account can never be credited twice for the same day, even if the
-- crediting trigger fires more than once for that day.
create unique index token_ledger_daily_checkin_once
  on public.token_ledger (account_id, date)
  where (reason = 'daily_checkin');

create index token_ledger_account_id_created_at_idx
  on public.token_ledger (account_id, created_at desc);

alter table public.token_ledger enable row level security;

create policy "token_ledger_select_own"
  on public.token_ledger for select
  using (auth.uid() = account_id);

grant select on public.token_ledger to authenticated;

-- Daily check-in credit trigger --------------------------------------------
create function public.handle_daily_entry_checkin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account_id uuid;
  v_qualifies boolean;
begin
  v_qualifies := (new.entry_type = 'no_symptoms')
    or (new.entry_type = 'text' and coalesce(btrim(new.text_content), '') <> '');

  if not v_qualifies then
    return new;
  end if;

  select account_id into v_account_id
  from public.household_boxes
  where id = new.box_id;

  insert into public.token_ledger (account_id, date, amount, reason)
  values (v_account_id, new.date, 7, 'daily_checkin')
  on conflict (account_id, date) where (reason = 'daily_checkin') do nothing;

  return new;
end;
$$;

create trigger daily_entries_checkin_credit
  after insert or update on public.daily_entries
  for each row
  execute function public.handle_daily_entry_checkin();

-- Wallet balance ------------------------------------------------------------
create function public.get_my_wallet_balance()
returns bigint
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(sum(amount), 0)::bigint
  from public.token_ledger
  where account_id = auth.uid();
$$;

grant execute on function public.get_my_wallet_balance() to authenticated;

-- Resolve a counterparty's wallet_code for display in the caller's own
-- history — never exposes email/location, and only for accounts the
-- caller has already transacted with (found via their own ledger rows).
create function public.get_counterparty_wallet_codes(p_account_ids uuid[])
returns table (account_id uuid, wallet_code text)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.wallet_code
  from public.accounts a
  where a.id = any(p_account_ids)
    and exists (
      select 1 from public.token_ledger tl
      where tl.account_id = auth.uid()
        and tl.counterparty_account_id = a.id
    );
$$;

grant execute on function public.get_counterparty_wallet_codes(uuid[]) to authenticated;

-- Peer transfer -------------------------------------------------------------
create function public.transfer_tokens(p_recipient_wallet_code text, p_amount integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_id uuid := auth.uid();
  v_recipient_id uuid;
  v_balance bigint;
begin
  if v_sender_id is null then
    raise exception 'Not signed in';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be a positive number of tokens';
  end if;

  select id into v_recipient_id
  from public.accounts
  where wallet_code = upper(btrim(p_recipient_wallet_code));

  if v_recipient_id is null then
    raise exception 'No account found with that wallet code';
  end if;

  if v_recipient_id = v_sender_id then
    raise exception 'You can''t send tokens to yourself';
  end if;

  -- Lock the sender's account row so concurrent transfers from the same
  -- sender can't both read the same balance and overspend.
  perform 1 from public.accounts where id = v_sender_id for update;

  select coalesce(sum(amount), 0) into v_balance
  from public.token_ledger
  where account_id = v_sender_id;

  if v_balance < p_amount then
    raise exception 'Insufficient balance';
  end if;

  insert into public.token_ledger (account_id, date, amount, reason, counterparty_account_id)
  values (v_sender_id, current_date, -p_amount, 'sent', v_recipient_id);

  insert into public.token_ledger (account_id, date, amount, reason, counterparty_account_id)
  values (v_recipient_id, current_date, p_amount, 'received', v_sender_id);
end;
$$;

grant execute on function public.transfer_tokens(text, integer) to authenticated;
