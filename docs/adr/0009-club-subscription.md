# ADR 0009: Kubi Club, an optional subscription next to the one-time Pro

- **Status:** Accepted (prices proposed; the Director confirms them with BJ-301)
- **Date:** 2026-12-10
- **Story:** BJ-340 (Club stories BJ-341–BJ-344)
- **Requirements:** FR-120, FR-121, FR-123, FR-124, §8.1, NFR-COST-1, OQ-62

## Context

Pro (one-time, 49 kr) pays for scale: big rooms, unlimited custom categories, saved sets. It is
bought once, mostly by hosts, so revenue stops when the host base stops growing. The owner parked
a Club subscription for phase 2 (OQ-62). It is for players who come back every day. The §8.1
principles still apply: no ads, no pay-to-win, the core game stays complete for free, and no upsell
during play (FR-124).

## Decision

Two layers that never unlock each other:

| Layer              | Who it is for                  | Type                                  | Proposed price (SEK, incl. VAT) |
| ------------------ | ------------------------------ | ------------------------------------- | ------------------------------- |
| **Pro**            | Hosts: scale and customisation | Non-consumable, unchanged             | 49 kr                           |
| **Club** (monthly) | Returning daily players        | Auto-renewing subscription, 1 month   | 29 kr / month                   |
| **Club** (yearly)  | Returning daily players        | Auto-renewing subscription, 12 months | 199 kr / year                   |

**Club includes** (each feature is a separate story and stays behind the entitlement):

1. A monthly themed category pack, live on the 1st of the month for members; others see a preview
   (BJ-341). Members keep the packs released while they were members.
2. Daily-challenge leagues per season, Bronze → Diamond (BJ-342). Free players keep the normal
   daily leaderboard.
3. Private friend and office leagues with an invite code (BJ-343).
4. Two streak shields a month, extended statistics and a shareable year-in-review, "Wrapped"
   (BJ-344).

**Never in Club:** anything that changes scoring, letters or validation. Club does not raise the
room limits, which stay Pro. Club has no ads to remove, and nothing a free player needs to finish
a game is locked.

**Store and RevenueCat:** two Play subscription products (`club_monthly`, `club_yearly`, ids
finalised with BJ-301) attached to one RevenueCat entitlement with the identifier **`club`**. The
webhook (ADR 0003) maps it like `pro`, and the event's `expiration_at_ms` becomes
`entitlements.expires_at`.

**Server truth:** `bj.has_club(uid)` is true only while an active `club` row has
`expires_at + 24 h > now()` (BJ-406: a renewal webhook that arrives a few hours late loses the
member nothing). So a missed RENEWAL webhook lapses Club on its own a day later, and an
EXPIRATION, REFUND or immediate CANCELLATION ends it at once. `SUBSCRIPTION_EXTENDED` moves the
expiry; `BILLING_ISSUE` keeps access until the store's grace period (or the paid period) ends. `get_entitlements` returns `club` and `clubExpiresAt`
(protocol 9). Club-only RPCs check `bj.has_club` on the server, never a client flag.

**Where it is sold:** only in the Store screen and in a Club card on Home, outside play,
validation and the podium (FR-124). The Store screen shows the renewal price, the period and how
to cancel (Play subscription centre) before purchase.

## Consequences

- Recurring revenue without ads. One more product type to support: cancellation, grace periods
  and refunds are handled by RevenueCat and the existing webhook, so no new infrastructure is needed
  and the cost stays ≈ $0 (NFR-COST-1).
- Every Club feature needs an entitlement test for both an active and an expired member.
- A member who lapses keeps what they earned: packs they received, league history and Wrapped.
  They lose the features that need Club: new drops, league promotion and shields.
- Prices are proposals until the Director confirms them (BJ-301). Changing a price is a store
  change only.
- Reversible: the `club` entitlement can be retired without touching Pro. Club features are behind
  `bj.has_club`, so switching them off means no member qualifies.

## Alternatives

| Option                       | Why not chosen                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Turn Pro into a subscription | Breaks the one-time promise to existing buyers. Hosts who play twice a year would churn.        |
| Ads with a paid "remove ads" | Ads are excluded forever (§8.1).                                                                |
| Consumable coins or hints    | Pay-to-win and a paid currency (§8.1).                                                          |
| Lifetime Club                | No recurring revenue. Pro already fills the one-time slot.                                      |
| Club unlocks Pro (bundle)    | Blurs the two layers and makes downgrades messy. A bundle can be tested later as a store offer. |
