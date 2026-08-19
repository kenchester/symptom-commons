-- Milestone 1 schema: accounts, household_boxes, daily_entries.
-- Everything else in the full data model (token_ledger, wallets, flags,
-- clinics, etc.) is out of scope until its own build-order step —
-- see docs/symptom-tracker-build-scope.md.

-- accounts ------------------------------------------------------------
-- One row per Supabase Auth user. Email/password live in auth.users;
-- this table only holds app-specific account state.
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  home_location jsonb,
  rate_limit_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.accounts is
  'App-level account record, 1:1 with auth.users. home_location is derived from IP with an optional manual override; never store more than a coarse location here.';

alter table public.accounts enable row level security;

create policy "accounts_select_own"
  on public.accounts for select
  using (auth.uid() = id);

create policy "accounts_update_own"
  on public.accounts for update
  using (auth.uid() = id);

-- Auto-create an accounts row whenever a new auth user signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.accounts (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- household_boxes -------------------------------------------------------
-- A household member's logging slot. Never store a real name here —
-- label must be a system-generated placeholder (e.g. "Member 2").
create table public.household_boxes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now()
);

comment on column public.household_boxes.label is
  'System-generated only (e.g. "Member 2") — never a real name. Enforced at the application layer, not the DB.';

alter table public.household_boxes enable row level security;

create policy "household_boxes_all_own"
  on public.household_boxes for all
  using (auth.uid() = account_id)
  with check (auth.uid() = account_id);

-- daily_entries -----------------------------------------------------------
create table public.daily_entries (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.household_boxes (id) on delete cascade,
  date date not null,
  entry_type text not null check (entry_type in ('no_symptoms', 'text')),
  text_content text,
  parsed_tags jsonb,
  location_snapshot jsonb,
  created_at timestamptz not null default now(),
  constraint daily_entries_one_per_box_per_day unique (box_id, date),
  constraint daily_entries_text_content_matches_type check (
    (entry_type = 'no_symptoms' and text_content is null)
    or (entry_type = 'text' and text_content is not null)
  )
);

comment on table public.daily_entries is
  'One row per household box per calendar day. parsed_tags is populated by the Claude tagging pipeline (future milestone), not at write time yet.';

alter table public.daily_entries enable row level security;

create policy "daily_entries_all_own"
  on public.daily_entries for all
  using (
    exists (
      select 1 from public.household_boxes b
      where b.id = daily_entries.box_id
        and b.account_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.household_boxes b
      where b.id = daily_entries.box_id
        and b.account_id = auth.uid()
    )
  );

create index daily_entries_box_id_date_idx on public.daily_entries (box_id, date);
