# Privacy: records of processing and privacy review

LEG-1, LEG-2, NFR-PRIV-1…5, BJ-317. This is the controller's **record of processing activities**
(GDPR art. 30) and the privacy review checklist for each release. The public policy is
`web/integritet.html` (sv) / `web/privacy.html` (en); both must say the same as this file.

- **Controller:** the developer of Bokstavsjakt (legal name, organisation number and address:
  Director to fill in, see `docs/OPEN-QUESTIONS.md`). Contact: `support@bokstavsjakt.se`.
- **Data protection officer:** not required (no large-scale processing of special categories, no
  systematic monitoring).
- **Data subjects:** players aged 13+ (and under-13 players who state their age; their profile
  gets free chat and public rooms disabled, FR-005). No profiling of minors, no ads (LEG-2).
- **Last reviewed:** 2026-12-03 (BJ-317) — repeat at every release (`docs/RELEASE.md`, row 9).

## Data minimisation (NFR-PRIV-1)

Collected: anonymous user id, nickname, avatar id, age-confirmation flag, settings, game
content (24 h), game stats, daily-challenge answers (7 days) and aggregates, purchases /
entitlements, moderation records, blocks/mutes, opt-in co-player pairs (30 days).

**Never collected:** e-mail, phone number, contacts, precise or coarse location, advertising id,
device identifiers beyond what the OS gives the store, IP addresses (not stored by our code),
push tokens (reminders are local, ADR-0005), chat history (broadcast only, FR-083).

`scripts/check-privacy.mjs` (verify step "Privacy schema") fails if any migration in
`supabase/migrations` declares a column named like e-mail, phone, address, location/latitude/
longitude, IP address, advertising/device id or push token. `scripts/check-cost.mjs` blocks
advertising-id and tracking SDKs.

## Records of processing

| #   | Purpose                                   | Data                                                                                                 | Lawful basis (GDPR art. 6)                                 | Retention                                                           | Processors / recipients           | Transfer outside EU                  |
| --- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------- | ------------------------------------ |
| P1  | Identity without sign-up (FR-003)         | Anonymous auth user id, created/last-seen timestamps                                                 | 6.1 b contract                                             | Until deletion; purged ≤ 30 days after "Radera mina data"           | Supabase (Auth)                   | No (EU region, Director to confirm)  |
| P2  | Profile (FR-002, FR-005, FR-110)          | Nickname, avatar id, age-confirmation flag, settings, Pro-badge choice                               | 6.1 b contract                                             | Until deletion                                                      | Supabase                          | No                                   |
| P3  | Running games (E03–E06)                   | Rooms, players, rounds, answers, answer reports, scores                                              | 6.1 b contract                                             | **24 h after game end** (NFR-SCALE-4); aggregated stats kept        | Supabase (DB, Realtime)           | No                                   |
| P4  | Chat (FR-080–083)                         | Message text / phrase id, sender id — broadcast only                                                 | 6.1 b contract                                             | **Not stored**                                                      | Supabase Realtime (transit)       | No                                   |
| P5  | Statistics (FR-130)                       | Games, wins, points, best round, letters, streak                                                     | 6.1 b contract                                             | Until deletion                                                      | Supabase                          | No                                   |
| P6  | Daily challenge (FR-070–072)              | Daily answers, score, rank; per-answer counts                                                        | 6.1 b contract                                             | Individual answers **7 days**; aggregate counts (no user id) kept   | Supabase                          | No                                   |
| P7  | Friends leaderboard (FR-072, OQ-27)       | (user, co-player, last played at) pairs                                                              | 6.1 a consent (opt-in)                                     | **30 days**, and on opt-out / deletion                              | Supabase                          | No                                   |
| P8  | Purchases (FR-120–123)                    | App user id (= anonymous id), product ids, entitlement state, store event ids                        | 6.1 b contract                                             | Until deletion (store keeps its own records)                        | RevenueCat, Google Play, Supabase | RevenueCat: USA (SCC / EU–US DPF)    |
| P9  | Moderation and safety (FR-090–094, LEG-3) | Reports (reporter, target, room, reason, content snapshot), bans, mutes, blocks, rate-limit counters | 6.1 f legitimate interest (player safety, store UGC rules) | Reports and snapshots **90 days**; blocks until removed or deletion | Supabase                          | No                                   |
| P10 | Product analytics (NFR-OBS-1, ADR-0008)   | Random analytics id (not the user id), closed event list, app version, OS                            | 6.1 a consent (FR-006)                                     | PostHog project retention (set to the minimum offered)              | PostHog (EU cloud)                | No (EU host)                         |
| P11 | Crash reporting (NFR-OBS-2)               | Stack traces, device model, OS, app version; PII scrubbed                                            | 6.1 a consent (FR-006)                                     | Sentry plan retention (≤ 90 days)                                   | Sentry                            | Choose the EU data region (Director) |
| P12 | Support e-mail (FR-095)                   | Whatever the player writes to `support@…`                                                            | 6.1 f legitimate interest                                  | Deleted 12 months after the case is closed                          | E-mail provider (Director)        | Depends on the provider              |
| P13 | Public web pages (NFR-PRIV-4)             | Server logs of the host (IP, user agent) — no trackers, no cookies                                   | 6.1 f legitimate interest                                  | Host's log retention                                                | GitHub Pages                      | USA (GitHub, DPF)                    |

## Consent (FR-006, NFR-PRIV-2)

- Analytics and crash reporting are **off until the player says yes**; the onboarding sheet has
  two equal buttons, dismissing = no. Changeable at any time in Settings; withdrawal stops
  sending immediately and deletes the local analytics id (ADR-0008).
- Without a key (dev, CI) the analytics and crash modules are no-ops.
- Tests (pending, APP track): BJ-136 (analytics wrapper) and BJ-321 (crash reporting) must
  unit-test "no event is sent before consent" and "withdrawal drops the queue"; link them here
  when they land.

## Retention jobs (NFR-PRIV-3)

One pg_cron job, `bj-retention` (`bj.retention_job()`), runs daily at 03:17 UTC (BJ-310). It is
idempotent, and the counts it returns show what each rule deleted. All rules are tested in
`supabase/tests/retention.test.ts` with the test clock.

| Rule          | Deletes                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Game content  | Closed rooms 24 h after the game ended, with rounds, answers, answer reports, review rows and seats      |
| Daily answers | `daily_answers` older than 7 days (aggregates in `daily_challenges` / `daily_stats` and the streak stay) |
| Moderation    | Reports with their snapshots 90 days after they were made                                                |
| Co-players    | Pairs not refreshed for 30 days                                                                          |
| Housekeeping  | Rate-limit events, idempotency keys and the stats ledger after 48 h                                      |
| Account purge | Rows without a foreign key of accounts no longer in `auth.users` (at the next run, ≤ 1 day)              |

`delete_my_data` removes an account's rows at once (BJ-251, `supabase/tests/delete-my-data.test.ts`).

## Data-subject rights (FR-111, FR-112, NFR-PRIV-5)

| Right                     | How                                                        | Test                                             |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------------------ |
| Access / portability      | Settings → "Exportera mina data" (`export_my_data`, JSON)  | `supabase/tests/export-my-data.test.ts` (BJ-252) |
| Erasure                   | Settings → "Radera mina data", ≤ 2 taps (`delete_my_data`) | `supabase/tests/delete-my-data.test.ts` (BJ-251) |
| Rectification             | Edit nickname / avatar                                     | `supabase/tests/profile.test.ts` (BJ-131)        |
| Withdraw consent / object | Settings toggle; e-mail for objections to P9               | App consent tests (BJ-136, pending)              |
| Complaint                 | IMY (imy.se), named in the policy                          | –                                                |

Purchases survive deletion at the store and can be restored ("Återställ köp"); this is stated in
the deletion dialog (docs/design/17-settings.md).

## Privacy review checklist (each release)

- [ ] This file and the public policy match the shipped build (new tables/columns? new SDK?).
- [ ] `npm run verify` passes the privacy schema and cost checks.
- [ ] No new processor without a row above, a policy update and the Director's OK.
- [ ] Consent default is off; analytics events contain no answers, nicknames or free text.
- [ ] Retention jobs ran in production in the last 24 h (`cron.job_run_details`).
- [ ] Export and delete tested on a device (QA checklist §7).
- [ ] Google Play data-safety form matches P1–P13 (Director).
