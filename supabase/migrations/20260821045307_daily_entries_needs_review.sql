-- Milestone 4: rule-based symptom tagging + red-flag detection.
-- needs_review is set by the deterministic classifier (breathing
-- difficulty, chest pain, severe bleeding, self-harm language) at
-- save time. This is only a flag for now — the actual human-review
-- queue and always-on crisis message are a later build-order step.
alter table public.daily_entries
  add column needs_review boolean not null default false;

create index daily_entries_needs_review_idx
  on public.daily_entries (needs_review)
  where needs_review;
