# Project: Symptom Commons (working name — rename freely)

A daily household symptom-logging app that feeds an aggregated community
trend view and a token-based participation reward, with an optional
human-reviewed (never automated) clinic escalation path for concerning
reports. Framed as a social service, not a venture-scale business.

Full design docs live in `/docs`:
- `symptom-tracker-mvp-plan.md` — original data model, feature list, guardrails
- `symptom-tracker-prior-art.md` — market/prior-art research and what it implies
- `symptom-tracker-build-scope.md` — feasibility-tiered feature scope and build order (the authoritative one — follow its tiers and its 12-step build order)

Read the relevant doc(s) before starting a milestone. Don't re-derive
design decisions already made in them — ask if something's ambiguous
rather than guessing.

## Tech stack (fixed, don't deviate)
- Next.js (App Router) + TypeScript + Tailwind
- Supabase: Postgres, Auth, Row-Level Security, Edge Functions, Realtime
- Vercel for hosting/deploys
- Claude API for symptom-tag parsing and severity classification
- No blockchain. Tokens are a plain Postgres ledger table.

## Non-negotiable guardrails (do not build around these)
- Household boxes never store a real name — system-generated labels only (e.g. "Member 2").
- Never plot individual entries on any map/aggregate view. Aggregate by
  location + date first, and suppress any cell below a minimum sample
  size (k-anonymity floor — default 5 distinct accounts) before display.
- No automated dispatch to emergency services, ever, at any tier. Flagged
  entries go to a human-review queue (a clinic's queue if one covers that
  location, otherwise a fallback admin queue) — a human decides next
  steps, not the AI.
- Self-harm–pattern language triggers an immediate, static, always-on
  crisis-resource message shown directly to the user — independent of
  clinic coverage or AI judgment quality. This is a keyed lookup, not an
  AI decision.
- AI follow-up questions before finalizing severity are capped at 2 per
  entry — no open-ended interview/dialogue trees.
- User data is never sold or shared with advertisers/third parties for
  marketing. State this as a real constraint on data-access code paths,
  not just a policy line.
- Clinic accounts require manual admin approval — never auto-approve.
- Clinic radius is computed from a geocoded registered address, not from
  the clinic's IP.

## Feature scope — follow the tiers in symptom-tracker-build-scope.md
In particular: the map/trends view is a location search box returning an
aggregated stats table (Tier 1). Do NOT build a live pannable/zoomable
interactive heatmap — that's explicitly out of scope for now (Tier 3).

## Working style for this project
- One milestone per session, from the build order in
  symptom-tracker-build-scope.md. Don't jump ahead to later milestones
  even if it seems easy to bundle them in.
- Stop and show your work at the end of each milestone rather than
  continuing on to the next one unprompted.
- Commit and (where the milestone includes deployable changes) redeploy
  to Vercel at the end of each session, so there's always a working,
  live version.
- Prefer the simpler Tier 1/2 implementation over a fancier one, even if
  a more impressive version is possible — this project is explicitly
  optimizing for "actually shippable by one person," not maximum polish.
