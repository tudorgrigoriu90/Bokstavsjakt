# Privacy: records of processing and privacy review

LEG-1, LEG-2, NFR-PRIV-1…5, BJ-317. This is the controller's **record of processing activities**
(GDPR art. 30) and the privacy review checklist for each release. The public policy is
`web/integritet.html` (sv) / `web/privacy.html` (en) / `web/confidentialitate.html` (ro); all must say the same as this file.

- **Controller:** Tudor Grigoriu, sole trader (enskild firma), Växjö, Sweden. The personal identity
  number (the sole trader's organisation number) and the street address are deliberately not
  published (OQ-68); the postal address is given on request. Contact: `info@nytta-ai.se`.
- **Data protection officer:** not required (no large-scale processing of special categories, no
  systematic monitoring).
- **Data subjects:** players aged 13+ (and under-13 players who state their age; their profile
  gets free chat and public rooms disabled and sees only quick phrases from others, FR-005;
  analytics and crash reporting can never be switched on, BJ-399). No profiling of minors, no
  ads (LEG-2).
- **Last reviewed:** 2026-12-06 (BJ-317) — repeat at every release (`docs/RELEASE.md`, row 9).

## Data minimisation (NFR-PRIV-1)

Collected: anonymous user id, nickname, avatar id, age-confirmation flag, settings, game
content (24 h), game stats, daily-challenge answers (7 days) and aggregates, purchases /
entitlements, moderation records, blocks/mutes, opt-in co-player pairs (30 days), and the
months a player was active (for the free-tier usage check, about two months).

**Never collected:** e-mail, phone number, contacts, precise or coarse location, advertising id,
device identifiers beyond what the OS gives the store, IP addresses (not stored by our code),
push tokens unless the player allows notifications with invite pushes on (on by default since
BJ-489; P16; reminders are local, ADR-0005),
chat history (broadcast only, FR-083).

**Search links (BJ-417).** In the review each answer has a "Search on Google" link. Nothing is
sent until the player taps it; then the browser opens a Google search for the category and the
answer in a new tab, outside the app. The app sends Google no id, nickname or room data, and
masked (profanity) answers have no link.

**Strangers in public rooms (BJ-160, BJ-381, BJ-399).** In a public room the other players are
people the player does not know. They see what members of any room see (nickname, avatar, Pro
badge, answers after each round); no extra data is shared. Blocks apply against every seated
player, players under 13 cannot enter, and strangers' custom category names are refused
(BJ-410).

**Club subscription expiry (BJ-340, BJ-406).** For a Club subscriber `entitlements` stores the
expiry time from the store (and the billing-retry grace), so Club ends on time. It is part of P8,
exported with the data and deleted with the account.

**Web client (BJ-282).** The web version calls the same RPCs and stores the same server data. On
the device the browser's local storage holds the Supabase session, settings and the daily draft
(the same keys the app keeps in its storage); no cookies, no trackers. The web pages say this in
the paragraph at the end of section 5 of the policy.

`scripts/check-privacy.mjs` (verify step "Privacy schema") fails if any migration in
`supabase/migrations` declares a column named like e-mail, phone, address, location/latitude/
longitude, IP address, advertising/device id or push token. `scripts/check-cost.mjs` blocks
advertising-id and tracking SDKs.

## Records of processing

| #   | Purpose                                                   | Data                                                                                                                                                                                                                                                                                                           | Lawful basis (GDPR art. 6)                                                                                            | Retention                                                                                                                                        | Processors / recipients                                          | Transfer outside EU                                                     |
| --- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| P1  | Identity without sign-up (FR-003)                         | Anonymous auth user id, created/last-seen timestamps                                                                                                                                                                                                                                                           | 6.1 b contract                                                                                                        | Until deletion; purged ≤ 30 days after "Radera mina data"                                                                                        | Supabase (Auth)                                                  | No (EU, eu-north-1 Stockholm)                                           |
| P2  | Profile (FR-002, FR-005, FR-110)                          | Nickname, avatar id, age-confirmation flag, settings, Pro-badge choice                                                                                                                                                                                                                                         | 6.1 b contract                                                                                                        | Until deletion                                                                                                                                   | Supabase                                                         | No                                                                      |
| P3  | Running games (E03–E06)                                   | Rooms, players, rounds, answers, answer reports, scores                                                                                                                                                                                                                                                        | 6.1 b contract                                                                                                        | **24 h after game end** (NFR-SCALE-4); aggregated stats kept                                                                                     | Supabase (DB, Realtime)                                          | No                                                                      |
| P4  | Chat (FR-080–083)                                         | Message text / phrase id, sender id — broadcast only                                                                                                                                                                                                                                                           | 6.1 b contract                                                                                                        | **Not stored** by us; Realtime keeps broadcasts about 3 days (transport)                                                                         | Supabase Realtime (transit)                                      | No                                                                      |
| P5  | Statistics (FR-130, FR-131)                               | Games, wins, points, best round, letters, streak; per-category success, rarest own valid answers, head-to-head results (FR-131)                                                                                                                                                                                | 6.1 b contract                                                                                                        | Until deletion                                                                                                                                   | Supabase                                                         | No                                                                      |
| P6  | Daily challenge (FR-070–072)                              | Daily answers, score, rank; per-answer counts                                                                                                                                                                                                                                                                  | 6.1 b contract                                                                                                        | Individual answers **7 days**; aggregate counts (no user id) kept                                                                                | Supabase                                                         | No                                                                      |
| P7  | Friends leaderboard (FR-072, OQ-27)                       | (user, co-player, last played at) pairs                                                                                                                                                                                                                                                                        | 6.1 a consent (opt-in)                                                                                                | **30 days**, and on opt-out / deletion                                                                                                           | Supabase                                                         | No                                                                      |
| P8  | Purchases (FR-120–123)                                    | App user id (= anonymous id), product ids, entitlement state, store event ids                                                                                                                                                                                                                                  | 6.1 b contract                                                                                                        | Until deletion (store keeps its own records)                                                                                                     | RevenueCat, Google Play, Supabase                                | RevenueCat: USA (SCC / EU–US DPF)                                       |
| P9  | Moderation and safety (FR-090–094, LEG-3)                 | Reports (reporter, target, room, reason, content snapshot), bans, mutes, blocks, rate-limit counters                                                                                                                                                                                                           | 6.1 f legitimate interest (player safety, store UGC rules)                                                            | Reports and snapshots **90 days**; blocks until removed; bans, mutes and the moderators' action log until deletion                               | Supabase                                                         | No                                                                      |
| P10 | Product analytics (NFR-OBS-1, ADR-0008)                   | Random analytics id (not the user id), closed event list, app version, OS                                                                                                                                                                                                                                      | 6.1 a consent (FR-006)                                                                                                | PostHog project retention (set to the minimum offered)                                                                                           | PostHog (EU cloud)                                               | No (EU host)                                                            |
| P11 | Crash reporting (NFR-OBS-2)                               | Stack traces, device model, OS, app version; PII scrubbed                                                                                                                                                                                                                                                      | 6.1 a consent (FR-006)                                                                                                | Sentry plan retention (≤ 90 days)                                                                                                                | Sentry                                                           | Choose the EU data region (Director)                                    |
| P12 | Support e-mail (FR-095)                                   | Whatever the player writes to `support@…`                                                                                                                                                                                                                                                                      | 6.1 f legitimate interest                                                                                             | Deleted 12 months after the case is closed                                                                                                       | E-mail provider (Director)                                       | Depends on the provider                                                 |
| P13 | Public web pages (NFR-PRIV-4)                             | Server logs of the host (IP, user agent) — no trackers, no cookies                                                                                                                                                                                                                                             | 6.1 f legitimate interest                                                                                             | Host's log retention                                                                                                                             | GitHub Pages                                                     | USA (GitHub, DPF)                                                       |
| P14 | Free-tier capacity check (NFR-SCALE-3)                    | (month, user id) of players active that month; daily counts without user ids                                                                                                                                                                                                                                   | 6.1 f legitimate interest (keeping the free service up)                                                               | Current and previous month; counts kept                                                                                                          | Supabase                                                         | No                                                                      |
| P15 | Optional Google account (FR-004, BJ-137)                  | Only if the player links Google: the Google account id, e-mail address and display name that Supabase Auth stores with the same auth user                                                                                                                                                                      | 6.1 b contract (the player asks to keep Pro and stats across phones)                                                  | Until the player deletes their data (the auth user is deleted with it)                                                                           | Supabase (Auth), Google (sign-in)                                | No (EU); Google as an independent controller of the Google account      |
| P16 | Friends and room invites (FR-084, FR-101, BJ-223, BJ-241) | Friend pairs and requests, room invites (room, from, to, time); only while invite pushes are on (on by default since BJ-489, registered after the player allows notifications in the OS prompt): an Expo push token, the app language and queued pushes (room code or friend request, sender nickname; BJ-454) | 6.1 b contract; the push token 6.1 a consent (the OS notification prompt; withdrawn with the Settings switch, OQ-253) | Friends until removed, a block or deletion; invites ≤ 1 day; push token until switched off, unregistered or deletion; queued pushes ≤ 15 minutes | Supabase; Expo push service, Google FCM / Apple APNs (push only) | Expo: USA (SCC); processor confirmed by the Director 2026-12-12 (OQ-84) |

## Consent (FR-006, NFR-PRIV-2)

- Analytics and crash reporting are **off until the player says yes**; the onboarding sheet has
  two equal buttons, dismissing = no. Changeable at any time in Settings; withdrawal stops
  sending immediately and deletes the local analytics id (ADR-0008).
- Without a key (dev, CI) the analytics and crash modules are no-ops.
- Tests: `app/src/analytics/index.test.tsx` ("track is a no-op without consent", "creates a
  random id on consent and deletes it when withdrawn"), `app/src/analytics/client.test.ts`
  ("drops the queue when consent is withdrawn before a flush"), `app/src/crash/crash.test.ts`
  ("stays off without consent", "starts on consent with scrubbing and no PII, and stops when
  consent is withdrawn") and `app/src/screens/onboarding/ConsentSheet.test.tsx` (BJ-136, BJ-321).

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
| Usage marks   | `usage_active_users` months before the previous one (`bj.usage_job()`, daily, BJ-311)                    |
| Account purge | Rows without a foreign key of accounts no longer in `auth.users` (at the next run, ≤ 1 day)              |
| Idle accounts | Anonymous accounts with no activity for 180 days and no purchase, with everything they own (BJ-392)      |
| Job history   | pg_cron run history older than 7 days (BJ-392)                                                           |
| Answer counts | `answer_frequency` answers seen only once, after 30 days (no personal data; BJ-392)                      |

`delete_my_data` removes an account's rows at once (BJ-251, `supabase/tests/delete-my-data.test.ts`).

Supabase Realtime itself stores every broadcast (also chat) in `realtime.messages` for about three
days before it drops the daily partition. Our code never reads chat text from there (the usage job
only counts messages): this is transport, not a chat history we keep (FR-083).

## Where the data lives

Every table, the record it belongs to (— = no personal data), what deletes its rows and its key
in `export_my_data`. Names in backticks in "Deleted by" are the keys `bj.retention_job()` returns,
or another job function; every row with a user id also goes with "Radera mina data".
`supabase/tests/privacy.test.ts` fails if a table, a retention rule or an export key is missing
here, so a schema change must update this file.

| Table                           | Record | Deleted by                                                                                                   | Export                                                                              |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `auth.users`                    | P1     | account deletion only                                                                                        | `profile` (user id)                                                                 |
| `public.profiles`               | P2     | account deletion; `anonymousUsers` (anonymous, idle 180 days, no purchase)                                   | `profile`                                                                           |
| `public.category_sets`          | P2     | the player, account deletion                                                                                 | `categorySets`                                                                      |
| `public.rooms`                  | P3     | `rooms` (24 h after the game); the sweep closes idle rooms                                                   | — (game content, shown in the app while it exists)                                  |
| `public.room_players`           | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.rounds`                 | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.answers`                | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.answer_reports`         | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.review_done`            | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.review_group_cache`     | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.round_submissions`      | P3     | with the room                                                                                                | — (game content)                                                                    |
| `public.idempotency_keys`       | P3     | `idempotencyKeys` (48 h), `orphans`                                                                          | — (request replay protection, 48 h)                                                 |
| `public.stats_games`            | —      | `statsGames` (48 h); room ids only                                                                           | —                                                                                   |
| `public.player_stats`           | P5     | account deletion only                                                                                        | `stats`                                                                             |
| `public.daily_streaks`          | P5     | account deletion only                                                                                        | `stats` (daily streak)                                                              |
| `public.daily_streak_shields`   | P5     | account deletion only (days a Club streak shield covered, BJ-344)                                            | `streakShields`                                                                     |
| `public.league_members`         | P5     | account deletion only (Club league tier, BJ-342)                                                             | `leagues`                                                                           |
| `public.league_history`         | P5     | account deletion only (closed seasons: tier, points, rank)                                                   | `leagueHistory`                                                                     |
| `public.private_leagues`        | P5     | when the last member leaves or deletes their account (name, invite code, country)                            | `privateLeagues`                                                                    |
| `public.private_league_members` | P5     | leaving the league, account deletion                                                                         | `privateLeagues`                                                                    |
| `public.friendships`            | P16    | removing the friend, a block, account deletion of either player (BJ-223)                                     | `friends`                                                                           |
| `public.room_invites`           | P16    | with the room, after a day, a block, account deletion of either player                                       | `roomInvites`                                                                       |
| `public.push_tokens`            | P16    | switching invite pushes off, Expo reporting the device unregistered, account deletion (BJ-241)               | `pushToken`                                                                         |
| `public.push_outbox`            | P16    | sent or dropped within 15 minutes, switching pushes off, a block, account deletion                           | — (a queue of at most 15 minutes)                                                   |
| `public.player_category_stats`  | P5     | account deletion only                                                                                        | `extendedStats`                                                                     |
| `public.player_rare_answers`    | P5     | account deletion only (at most 20 per player)                                                                | `extendedStats`                                                                     |
| `public.head_to_head`           | P5     | account deletion of either player                                                                            | `extendedStats`                                                                     |
| `public.answer_frequency`       | —      | `answerFrequency` (seen once, after 30 days)                                                                 | —                                                                                   |
| `public.daily_answers`          | P6     | `dailyAnswers` (7 days)                                                                                      | `dailyAnswers`                                                                      |
| `public.daily_starts`           | P6     | deleted after 7 days by the daily job                                                                        | — (Start time of the 90 s timer only)                                               |
| `public.daily_challenges`       | —      | kept (letter and categories of the day)                                                                      | —                                                                                   |
| `public.daily_stats`            | —      | kept (answer counts without user ids)                                                                        | —                                                                                   |
| `public.co_players`             | P7     | `coPlayers` (30 days), opt-out                                                                               | `coPlayers`                                                                         |
| `public.entitlements`           | P8     | account deletion only                                                                                        | `entitlements`                                                                      |
| `public.entitlement_log`        | P8     | `orphans` (after the account is gone)                                                                        | `entitlementLog`                                                                    |
| `public.entitlement_events`     | —      | kept (store event ids and counts for idempotency, no user id)                                                | —                                                                                   |
| `public.moderation_reports`     | P9     | `reports` (90 days)                                                                                          | `reportsAuthored` (reports about the player are left out: they reveal the reporter) |
| `public.blocks`                 | P9     | the player, account deletion                                                                                 | `blocks`                                                                            |
| `public.rate_limit_events`      | P9     | `rateLimitEvents` (48 h), `orphans`                                                                          | — (abuse protection, 48 h)                                                          |
| `public.request_counts`         | P9     | `bj.prune_request_counts` (hourly, minute windows after 1 h, others after 2 days); cascades with the account | — (abuse protection: request counts per minute/hour/day, no content)                |
| `cron.job_run_details`          | —      | `cronRuns` (after 7 days)                                                                                    | — (job run log, no personal data)                                                   |
| `admin.actions`                 | P9     | account deletion only                                                                                        | — (a running mute or ban is on `profile`; moderators' notes stay internal, OQ-66)   |
| `public.usage_active_users`     | P14    | `bj.usage_job` (months before the previous one)                                                              | `activeMonths`                                                                      |
| `public.usage_daily`            | —      | kept (daily counts)                                                                                          | —                                                                                   |
| `public.app_config`             | —      | configuration                                                                                                | —                                                                                   |
| `public.category_library`       | —      | content                                                                                                      | —                                                                                   |
| `public.club_drops`             | —      | content                                                                                                      | —                                                                                   |
| `public.league_seasons`         | —      | kept (closed seasons per country, no personal data)                                                          | —                                                                                   |
| `public.dictionary_entries`     | —      | content                                                                                                      | —                                                                                   |
| `public.languages`              | —      | content                                                                                                      | —                                                                                   |
| `public.language_folds`         | —      | content                                                                                                      | —                                                                                   |
| `public.ui_languages`           | —      | content (the app and profanity-list languages, BJ-425)                                                       | —                                                                                   |
| `public.packs`                  | —      | content                                                                                                      | —                                                                                   |
| `public.profanity_allow`        | —      | content                                                                                                      | —                                                                                   |
| `public.profanity_terms`        | —      | content                                                                                                      | —                                                                                   |
| `public.seasonal_sets`          | —      | content                                                                                                      | —                                                                                   |

## Data-subject rights (FR-111, FR-112, NFR-PRIV-5)

| Right                     | How                                                        | Test                                                                                                               |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Access / portability      | Settings → "Exportera mina data" (`export_my_data`, JSON)  | `supabase/tests/export-my-data.test.ts` (BJ-252); `privacy.test.ts` (every key documented)                         |
| Erasure                   | Settings → "Radera mina data", ≤ 2 taps (`delete_my_data`) | `supabase/tests/delete-my-data.test.ts` (BJ-251): afterwards no row in `public`, `admin` or `auth` mentions the id |
| Rectification             | Edit nickname / avatar                                     | `supabase/tests/profile.test.ts` (BJ-131)                                                                          |
| Withdraw consent / object | Settings toggle; e-mail for objections to P9               | `app/src/analytics/index.test.tsx`, `app/src/crash/crash.test.ts` (BJ-136, BJ-321)                                 |
| Complaint                 | IMY (imy.se), named in the policy                          | –                                                                                                                  |

Purchases survive deletion at the store and can be restored ("Återställ köp"); this is stated in
the deletion dialog (docs/design/17-settings.md).

## Privacy review checklist (each release)

- [ ] This file and the public policy match the shipped build (new tables/columns? new SDK?).
- [ ] `npm run verify` passes the privacy schema and cost checks.
- [ ] No new processor without a row above, a policy update and the Director's OK.
- [ ] Consent default is off; analytics events contain no answers, nicknames or free text.
- [ ] Retention jobs ran in production in the last 24 h (`cron.job_run_details`).
- [ ] Export and delete tested on a device (QA checklist §7).
- [ ] Google Play data-safety form matches P1–P14 (Director).
