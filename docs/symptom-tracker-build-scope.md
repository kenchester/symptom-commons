# Global Symptom Tracker — Scoped Build Plan (v2)

This supersedes the feature list in the first MVP plan with what we've refined since: no automated emergency dispatch, an Infermedica-style bounded follow-up flow for the AI, and everything below re-sorted by how realistic it is for Claude Code to actually build well — not just whether it's theoretically possible.

## How to read the tiers

- **Tier 1 — straightforward.** Standard CRUD, standard integrations, well-trodden libraries. Claude Code should produce solid working code on the first real pass.
- **Tier 2 — moderate.** Real complexity (external APIs, multi-step logic, state machines) but within reach with a focused session and some iteration.
- **Tier 3 — high engineering risk for an MVP.** Technically possible, but the kind of thing that looks like one feature and is actually a small platform (geospatial infra, real-time tiling, adaptive ML). For each of these I've suggested a Tier 1/2 substitute that delivers most of the same value.

## The map, resolved (your example)

This is the clearest Tier 3 case in the whole project, so it's worth walking through explicitly since you used it as the calibration example.

**Tier 3, avoid for MVP:** a live, pannable/zoomable interactive map where hotspots render dynamically at every zoom level from real-time aggregated data, with AI anomaly detection driving the color intensity. This isn't really "a map feature" — it's geospatial tiling infrastructure (PostGIS, vector tiles or a tile server, spatial indexing), a performance problem (aggregation has to be precomputed per zoom level or it'll be slow/wrong), and a statistics problem (an anomaly model that behaves sensibly at wildly different population densities) all bundled together. This is the kind of thing that demos badly before it demos well — easy to end up with a map that's technically running but visually misleading or slow.

**Tier 1, build first:** a location search box — type a city, region, or country — that returns an aggregated stats table for that place: top symptom tags by frequency over the trailing 7/14/30 days, a simple trend indicator (up/down/flat vs. the prior period), and the sample size (with the k-anonymity floor so nothing shows below a minimum number of distinct reporters). This is just a parameterized SQL query grouped by location and date, rendered as a table. It delivers the actual value people want ("what's going around near me right now") without any geospatial engine at all.

**Tier 2, reasonable v1.5 add-on:** a static, non-interactive choropleth — color countries or states/provinces on a fixed map using an off-the-shelf boundary dataset and a standard charting library (e.g., `react-simple-maps`), refreshed on a daily batch job rather than live. No pan/zoom, no tiling, no custom infra — just "this shape gets this color today." That gets you a visual map without touching Tier 3 territory.

I'd build the search+table version first, ship it, and only consider the static choropleth once that's proven useful. The interactive real-time map stays out of scope until there's a reason (and probably a dedicated geospatial engineer) to justify it.

## Feature-by-feature scope

| Feature | Tier | Notes |
|---|---|---|
| Accounts, household boxes, daily entry form (checkbox + text) | 1 | Standard auth + CRUD |
| Token ledger, daily 7-token credit logic, wallet balance | 1 | DB transaction logic, well-understood pattern |
| Send tokens by account ID | 1 | Ledger debit/credit pair in a transaction |
| QR generation + scan for send/redeem | 2 | Off-the-shelf libraries exist both directions; a bit more integration work than plain CRUD |
| Merchant accounts + redemption flow | 1–2 | CRUD plus the QR piece above |
| IP-based location capture + manual postal code override | 1 | Off-the-shelf geolocation API |
| Location search → aggregated symptom table (see above) | 1 | Parameterized SQL, no map engine |
| Static choropleth map (v1.5) | 2 | Off-the-shelf boundary data + charting lib, daily batch refresh |
| Live interactive zoomable hotspot map | 3 — avoid | Needs geospatial tiling infra; substitute above covers the value |
| AI parsing of free text into structured symptom tags | 2 | One Claude API call per entry with a structured output schema; the prompt design is the real work, not the plumbing |
| Severity classification (self-care → flag-for-review tiers, Infermedica-style) | 2 | Same call, extended; start with a fixed tier list and a red-flag phrase list rather than a fully learned model |
| Bounded AI follow-up questions before finalizing severity | 2 | Cap it at 1–2 follow-up questions max per entry, not an open-ended interview — keeps the conversation state simple (a couple of fields, not a full dialogue tree) |
| Simple statistical trend/anomaly detection (z-score or EWMA vs. rolling baseline) | 1–2 | A scheduled job doing straightforward stats — real but not exotic |
| Human-review flag queue (in-app, for you/admins/clinics) | 1 | Standard queue UI with status field |
| Clinic accounts + manual admin approval | 1 | CRUD + an approval flag; resist auto-approval regardless of how tempting it is to skip |
| Clinic radius from registered address (geocoded) | 2 | One geocoding API call at registration time, then simple distance math — not hard, just an external dependency to wire up |
| Clinic scoped reply-access to a specific flagged box | 2 | The access-control logic (time-limited, box-specific grants) needs care, but it's a data-model problem, not an infra problem |
| Regional fallback when no clinic covers an area | 1–2 | A static per-country table of emergency numbers/crisis lines, shown whenever a flag has no clinic in range — build this before clinic density exists anywhere, not after |
| Always-on crisis resource display for self-harm–pattern entries | 1 | Independent of clinic coverage — a static lookup by country, always shown, no AI judgment call required for this part to work |
| Clinic re-verification checkpoint after month 1 (Sybil control) | 2 | New workflow, but conceptually simple: a scheduled check + a lightweight clinic-side confirmation action |
| Multi-language UI + multi-language free-text parsing | 2–3 | Claude handles multilingual free text reasonably natively for tagging; full UI localization polish across many languages is real scope — I'd ship English-first and add languages incrementally rather than promise "global" UI on day one |

## The escalation design (no automated EMS dispatch)

Every flagged entry — whether from the red-flag phrase list or the AI's severity classification — goes to a human-review queue, never straight to emergency services. What happens next depends on what's actually available where the person is, and that's fine to be explicit about rather than pretend otherwise:

1. If a verified clinic covers that location, the flag routes to their queue and a clinic staffer decides what to do, including whether to advise the person to seek emergency care themselves.
2. If no clinic covers that location yet, the flag still lands in a fallback review queue (you, or trusted volunteers, in the early going) so nothing silently disappears just because coverage is thin there — and the person still immediately sees a static "this may need medical attention" message with whatever local emergency/crisis contact info exists for their country.
3. Self-harm–pattern language gets the same non-dispatch treatment, but the crisis-resource message shows automatically and immediately regardless of whether any human has reviewed it yet — that part doesn't wait on clinic coverage or AI accuracy, it's just a static, always-on safety net keyed off a phrase/pattern match.

This keeps a human in the loop everywhere, degrades gracefully in places with no clinic partner yet, and leaves room to get much more sophisticated about routing later without ever having shipped an MVP that auto-pings emergency services on a false positive.

## The AI follow-up flow (Infermedica-inspired, bounded)

Rather than a free-form conversation, model it as: entry text → Claude extracts tags + a provisional severity tier → if the tier is ambiguous (e.g., a red-flag term appears but severity is unclear from one sentence), the AI asks up to two short clarifying questions drawn from a fixed set tied to that symptom category (closer to Infermedica's "triage tuples" than an open dialogue) → tier is finalized and either saved normally, shown a self-care note, or flagged for human review per the rules above. Capping it at two questions keeps the state you have to track small (a couple of answer fields, not a conversation history) and keeps this in Tier 2 rather than sliding into Tier 3 adaptive-interview territory.

## Suggested build order (updated)

1. Scaffold: Next.js + Supabase, auth, `accounts` / `household_boxes` / `daily_entries`
2. Daily logging UI + IP/manual location capture
3. Token ledger + wallet + peer transfer
4. Location search → aggregated table view (the Tier 1 map substitute)
5. AI tagging pipeline (Claude API call on entry write)
6. Severity classification + bounded follow-up questions
7. Human-review flag queue + country-level fallback resource lookup + always-on crisis message
8. Clinic accounts, admin approval, geocoded radius, scoped reply-access
9. Clinic re-verification checkpoint (month-1 Sybil control)
10. Merchant accounts + QR redemption
11. Static choropleth map (v1.5, optional)
12. Multi-language rollout (incremental, English first)

Steps 1–4 alone already form a genuinely usable product (log symptoms, earn/send tokens, see what's trending near you) before any AI or clinic machinery is involved, which is a good natural checkpoint to pause and use it for real before building further.
