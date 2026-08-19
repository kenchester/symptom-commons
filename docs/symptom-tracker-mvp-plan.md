# Global Symptom Tracker — MVP Build Plan

## Decisions locked in

- **Scope:** full v1 — daily logging, token wallet with peer-to-peer transfer, global map/AI trend detection, and clinic verification + reply-access all ship together.
- **Tokens:** transferable between users (by ID or QR), redeemable with community partners. *Flag: as this scales, transferability + real-world redemption starts to resemble a stored-value/money-transmission product in some jurisdictions — worth a legal review before opening redemption to unaffiliated third parties or letting balances grow large. Not a blocker for building the MVP, just don't market it as "currency."*
- **Launch:** open/global signup from day one, not a hyperlocal pilot.
- **Identity:** email + password with light per-device/IP rate limiting for MVP; phone verification is the planned upgrade once token-farming abuse shows up in the data.

## Tech stack (matches your existing pattern from Seatmate / WashList)

- **Frontend/app:** Next.js (App Router) + Tailwind
- **Backend:** Supabase — Postgres, Auth, Row-Level Security, Edge Functions, Realtime (for clinic reply notifications)
- **Hosting:** Vercel
- **AI:** Claude API for (a) parsing free-text entries into structured symptom tags, (b) classifying "dangerous symptom" flags, (c) periodic anomaly detection over aggregated regional time series
- **Map:** Mapbox GL or deck.gl for the aggregated heat/choropleth view (exact symptom-level points should never be plotted — always aggregate to a grid cell or postal-code bucket first)
- **Location:** IP geolocation (e.g. ipapi/MaxMind) as the default signal, with an optional user-entered postal code to correct it, since IP accuracy varies a lot by carrier/region

## Data model (core tables)

- `accounts` — id, email, password hash (via Supabase Auth), created_at, home_location (derived from IP + optional manual override), rate_limit_state
- `household_boxes` — id, account_id, label (system-generated, e.g. "Member 2" — never a real name), created_at
- `daily_entries` — id, box_id, date, entry_type (`no_symptoms` | `text`), text_content (nullable), parsed_tags (jsonb, from Claude parsing), location_snapshot, created_at
- `token_ledger` — id, account_id, date, amount, reason (`daily_checkin`, `sent`, `received`, `redeemed`), counterparty_account_id (nullable), created_at
- `wallets` — account_id, balance (denormalized for speed, reconciled against ledger)
- `flags` — id, entry_id, severity, ai_rationale, status (`open`/`reviewed`/`dismissed`), created_at
- `clinics` — id, name, verified_status, registered_address, lat/lon (from address, not IP), radius_km (default 20), contact_email, verification_docs
- `clinic_reply_grants` — clinic_id, box_id (or account_id), flag_id, expires_at — the scoped, time-limited link that lets a clinic message one specific box about one specific flag, rather than open-ended access
- `messages` — id, grant_id, sender_type (`clinic`), body, sent_at, read_at
- `merchants` — id, name, location, redemption_terms
- `redemptions` — id, account_id, merchant_id, token_amount, qr_code_id, redeemed_at

## Feature breakdown

**1. Accounts & household boxes** — signup/login, add/remove boxes (no name field, ever), daily entry screen: one row per box, each with a checkbox ("no symptoms/feeling good") and a text field, mutually exclusive-ish (checking the box clears/disables the text field for that box).

**2. Token engine** — a daily job (or on-write trigger) that checks: did *any* box on this account have a qualifying entry (checkbox or non-empty text) today? If yes and no `daily_checkin` ledger row exists yet for today, credit 7 tokens. Wallet balance is a sum of the ledger, reconciled nightly. Transfers: send-by-ID and send-by-QR both just write a debit/credit pair to the ledger inside a transaction.

**3. Map & aggregation** — never render individual entries. Aggregate `daily_entries` by geographic grid cell (or postal code) and day, and only display a cell once it has a minimum sample size (k-anonymity threshold, e.g. 5+ distinct accounts) to avoid single-household outbreaks appearing on the public map and to reduce false-positive panic in low-density areas.

**4. AI trend detection** — two layers: (a) Claude parses each free-text entry into structured tags (symptom category, rough severity) at write time — this is what makes the data usable for both search and future stats models; (b) a scheduled job runs anomaly detection (something as simple as a z-score/EWMA against each region's rolling baseline is a reasonable MVP starting point) over the aggregated, tagged data to surface "this looks statistically unusual" regions, which is what populates the map's trend layer.

**5. Dangerous-symptom flagging** — a rule set + Claude classification step runs on each parsed entry; anything matching a "seek care" pattern (chest pain, difficulty breathing, stroke signs, etc.) creates a `flags` row and — critically — immediately shows the user an in-app disclaimer ("this may need urgent care — consider contacting a doctor or emergency services") regardless of whether any clinic ever sees it. Don't make the safety message dependent on clinic involvement.

**6. Clinic accounts & reply access** — clinic signup requires manual admin approval for MVP (a simple admin review queue is fine — don't auto-approve clinic status). Radius is set from the clinic's *registered address*, not IP, with 20km default and an adjustable value. When a flag occurs within a clinic's radius, it appears in that clinic's queue; the clinic can open a scoped `clinic_reply_grant` to message that specific box. The account holder always sees which clinic is messaging and can decline/block.

**7. Merchant redemption** — merchant accounts, a generated QR per merchant (or per transaction) that a user scans to redeem tokens, redemption terms shown before confirming, redemption history for both sides.

**8. Guardrails to build in from day one, not bolt on later:**
- Terms of service + in-app disclaimer that this is not a diagnostic tool and not for emergencies (with a persistent "in an emergency, call [local emergency number]" line)
- k-anonymity threshold on all map/aggregate views (see above)
- Rate limiting on account creation and daily check-ins per IP/device
- Manual clinic verification queue (resist the urge to auto-approve to move faster — this is your main abuse surface for "write access")
- Audit log on every clinic → user message, and an easy in-app "report this clinic" action

## Suggested build sequence for Claude Code

1. **Scaffold** — Next.js + Supabase project, auth, base schema/migrations for `accounts`, `household_boxes`, `daily_entries`
2. **Core logging loop** — daily entry UI (boxes, checkbox, text field), IP + manual location capture
3. **Token engine** — ledger table, daily credit logic, wallet balance, basic "my tokens" screen
4. **Peer transfer** — send by account ID, QR generation/scan for send
5. **AI tagging pipeline** — Claude API call on entry write to produce `parsed_tags`; store alongside entry
6. **Aggregation + map** — grid/postal aggregation job, k-anonymity filter, map UI (read-only, public)
7. **Anomaly/trend layer** — scheduled job for baseline + anomaly scoring, surfaced on the map
8. **Dangerous-symptom flagging + user-facing disclaimer** — rule/Claude classification, in-app urgent-care message
9. **Clinic accounts + admin verification queue**
10. **Clinic reply-access + scoped messaging** — radius grant logic, messaging UI, audit log
11. **Merchant accounts + redemption flow**
12. **Admin tooling** — clinic approval queue, abuse/report review, basic metrics dashboard

Each of these is a reasonable size for one focused Claude Code session/PR. I'd build and deploy 1–4 first so you have a working, usable habit loop (log symptoms, earn tokens, send tokens) before layering in the AI/clinic machinery in 5–10, and merchant/admin tooling last.

## Open items to nail down before or during the build

- What exact symptom taxonomy (if any) backs the quick-tag layer, and in which languages first for a "global" launch
- Legal review of the token transfer/redemption model before opening it to unaffiliated merchants
- Who reviews and approves clinic applications in the MVP (you, manually, at first is fine)
- What the k-anonymity minimum sample size should be, and at what grid resolution (city vs. postal code vs. lat/lon bucket)
