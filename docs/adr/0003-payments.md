# ADR 0003: Payments through RevenueCat, with a server-side webhook as the entitlement truth

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** FR-120, FR-121, FR-122, FR-123, LEG-4, NFR-SEC-6, NFR-SEC-7, NFR-COST-1, D4, OQ-6

## Context

Pro (49 kr) and category packs are non-consumable store purchases (PRD §8). Entitlements must be
verified server-side (FR-123), the server enforces Pro limits, restore must work without an
account (FR-122), and iOS should be a configuration change, not a rewrite. The PRD prefers
RevenueCat (D4 default) and asks for an ADR.

## Decision

- Use **RevenueCat** (`react-native-purchases`, MIT) on the client for offerings, purchase and
  restore. The RevenueCat app user id is the Supabase anonymous user id, so webhook events map to
  a profile.
- RevenueCat calls a **Supabase Edge Function webhook** (`revenuecat-webhook`). It checks the
  shared secret in the `Authorization` header with a constant-time compare (the secret lives only
  in function secrets, NFR-SEC-6), then upserts
  `entitlements(user_id, product_id, active, source, updated_at)`. Every change is logged
  (NFR-SEC-7). Events are idempotent by event id.
- Server functions (`create_room`, `save_category_set`, …) read only `entitlements`; the client's
  RevenueCat state drives UI only and is never trusted.
- All store code sits behind a `PurchasesService` interface, with a fake for tests and for builds
  without a RevenueCat key (OQ-5).

## Consequences

- $0 fixed cost below RevenueCat's free revenue threshold (verify at integration time, OQ-28;
  recorded in `docs/COSTS.md`). The store fee (15 % small-developer tier) applies regardless.
- A third-party processor sees the anonymous app user id and purchase history; listed in
  `docs/PRIVACY.md` and the privacy policy.
- If the webhook is down, purchases still succeed at the store; RevenueCat retries, and the client
  re-reads `get_entitlements` after purchase or restore. A buyer may wait seconds to minutes for
  the server to agree; the UI shows "Köpet behandlas…".
- Reversible: direct Play Billing would be a new `PurchasesService` implementation plus a Play
  real-time notification webhook writing the same table.

## Alternatives

| Option                                 | Why not chosen                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Direct Google Play Billing + Play RTDN | Needs a Pub/Sub push endpoint, receipt validation with a service account, and a second iOS path. |
| A client-only IAP library              | We would still have to build server receipt validation ourselves.                                |
| Trust the client's purchase state      | Violates FR-123 and NFR-SEC-2: a modified client could unlock Pro.                               |
| Web checkout                           | Not allowed for digital goods inside a Play app; VAT handling would be ours.                     |
