# ADR 0008: Analytics via the PostHog HTTP capture API (EU), no SDK, consent-gated

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-OBS-1, NFR-PRIV-2, FR-006, LEG-2, NFR-MAINT-5, NFR-COST-1, OQ-5

## Context

The KPIs (§2.3) need a small, fixed event list (NFR-OBS-1). Analytics may run only after consent
(FR-006), in the EU, with person profiles disabled where possible (NFR-PRIV-2), and must never
include answers or nicknames. SDKs add size, autocapture, session recording, device identifiers
and their own persistence — all things we would have to switch off and keep switched off.

## Decision

- Send events with a plain `fetch` POST to PostHog's **EU** capture endpoint (the `/batch/`
  endpoint on the EU ingestion host), using only the public project key (Director-provided, OQ-5).
- An `analytics` module with a **typed, closed event list**: `app_open`, `room_created`,
  `room_joined` (`source`: code/link/QR), `game_started`, `round_completed`, `game_completed`,
  `daily_started`, `daily_completed`, `store_viewed`, `purchase_completed`, `limit_hit`,
  `report_sent`. Properties are typed and non-personal; free-text properties are impossible.
- `distinct_id` is a **random analytics id** created on consent and deleted on withdrawal — never
  the Supabase user id. Events set `$process_person_profile: false`.
- **Consent gate:** without consent (the default) the module is a no-op and keeps no queue.
  Withdrawing consent stops sending immediately and drops any queue.
- Events are batched in memory and flushed on app background or every 30 s; failed sends are
  dropped after one retry. No key means a no-op, so builds and tests work without it.

## Consequences

- No SDK weight, no autocapture, no session replay, nothing tracked that we did not list.
- We lose SDK features (flags, surveys, automatic lifecycle events) that we do not need; flags
  live in `app_config` (ADR-0004).
- The capture API is public and stable, but a breaking change on PostHog's side needs a code
  change; the module is small and unit-tested with a fake `fetch`.
- PostHog receives the client IP with each request; the project is set to discard IPs, and the
  privacy policy says so.

## Alternatives

| Option                           | Why not chosen                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------- |
| PostHog React Native SDK         | Extra dependency and persistence; autocapture and replay must be kept disabled.   |
| Firebase / Google Analytics      | Advertising-id adjacent, US processor, a harder consent story for minors (LEG-2). |
| Self-hosted analytics            | Needs a server we would pay for and operate.                                      |
| Our own events table in Supabase | Eats the free database and gives no dashboards.                                   |
