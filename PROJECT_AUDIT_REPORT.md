# Project Audit Report: Kubi (repository "Bokstavsjakt")

| Field           | Value                                                                              |
| --------------- | ---------------------------------------------------------------------------------- |
| Audit date      | 2026-12-09                                                                         |
| Commit audited  | `690808c` on `main` (195 commits, 2026-12-01 to 2026-12-09)                        |
| Type            | Independent, read-only assessment. No source file was changed.                     |
| Audit artefacts | This file only. `node_modules/` was installed locally to run the checks (ignored). |
| Last updated    | 2026-12-10: "Remediation status" and "Review of work after the audit" added.       |

## How to read the evidence labels

Every finding carries one of these labels. They matter: do not treat an R or H item as proven.

| Label | Meaning                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------- |
| **V** | Verified. I traced it in the code myself, or ran the command and saw the result.                           |
| **R** | Reviewed. A track reviewer traced it in code and cited file and line; I did not re-trace it independently. |
| **H** | Hypothesis. Plausible from the code, but needs a device, a real Supabase project or a concurrency test.    |
| **N** | Not verifiable from the repository (dashboards, store consoles, live configuration).                       |

Nothing in this report was reproduced on a phone or against the live backend. The live Supabase
project was never contacted.

---

## Remediation status (updated 2026-12-10)

The sections below describe commit `690808c` and have not been rewritten. Since the audit, two
of the eleven release blockers and two findings from the later review (REV-1, REV-3) have been
worked on at the owner's request. All four fixes are tested at unit or component level only. None
has been tried on a device, the SQL test suite was not run (no local Postgres), and the CI result
on GitHub was not checked. **The ratings and the four
readiness verdicts are therefore unchanged.**

| Finding | Status                | Story  | Commit    | What changed                                                                                                                                                                                                                                             | Still open                                                                                                                                                                          |
| ------- | --------------------- | ------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| APP-1   | Fixed, not yet proven | BJ-363 | `599ebd2` | The app calls `heartbeat` when it connects to a room and every 10 s after that, independent of the realtime channel. A newer room version in the answer triggers a resync. The beat stops in the background and restarts at once on return (OQ-76).      | A game on two phones longer than five minutes. The integration test against the SQL harness (recommendation G1) was not written.                                                    |
| REV-3   | Fixed                 | BJ-367 | `f512c85` | Locked Club drops are hidden in the category picker unless the client flag `club` is on (default off). Owned drops still show.                                                                                                                           | Turn the flag on in `app_config.flags` when Club is on sale.                                                                                                                        |
| REV-1   | Partly fixed          | BJ-369 | `8ad36b2` | The app accepts a `get_entitlements` answer from a database without the Club migration and reads it as "not in Club". No schema change.                                                                                                                  | Older builds against a database with the migration: server change, see the review section.                                                                                          |
| APP-2   | Partly fixed          | BJ-366 | `53dad8a` | Answers are sent at once when the app is in the background during the grace period. On a phone, leaving while answering sends a sheet with at least one answer and locks it, with a banner (OQ-79). The send timer is armed from the round deadline too. | Leaving the room screen with the back button still loses the answers. The early send is final until the server accepts updates (recommendation A6). The retry backoff is unchanged. |

Two decisions were taken for the owner as safe defaults and are open for review:

- **OQ-76.** A host who leaves the app, or hides the browser tab, for more than 30 s loses the
  host role, because the heartbeat stops in the background.
- **OQ-79.** On a phone, switching apps while answering hands in the sheet for that round. This
  sends before the round ends, which FR-033 does not foresee.

Not started: APP-3 (the loss is silent), DB-1 / APP-8, APP-5, OPS-14, OPS-4, OPS-3, PROD-1,
PROD-2, PROD-3 and OPS-16, and every finding outside the release blockers.

Since the audit, `main` has also received feature work from another session. Five of those
commits were reviewed on 2026-12-10; the result is the next section. The feature work goes
against the feature freeze this report recommends in section 20.

---

## Owner decisions (2026-12-10)

Recorded at the owner's request "so we know in future". Each decision is also an `OPEN-QUESTIONS.md`
row; the work it creates is a story in epic BJ-E23 (`docs/BACKLOG.md`). Tasks only the owner can do
are in `docs/OWNER-TASKS.md`.

| Topic                       | Decision                                                                                                                                                                                                                     | Where              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Feature freeze (§20)        | **Yes.** Only audit fixes until the P0 stories of BJ-E23 are DONE and a real game has been played on two phones.                                                                                                             | OQ-85, `CLAUDE.md` |
| Launch scope (§11)          | Hide only **free-text chat** and the **school packs**. Free-text chat stays off until the owner decides it ships. Romania, the daily challenge, packs, Club, public rooms and friends stay.                                  | OQ-86, BJ-371      |
| Under 13 (OPS-16)           | **Keep** the under-13 path, since free-text chat is off. Conditions: telemetry always off under 13, no public rooms under 13, no free text from strangers; the owner checks the Google Play Families policy and GDPR art. 8. | OQ-87, BJ-399      |
| Review reports (DB-1)       | **Each tap is sent at once** and counts when the timer closes; "Klar" only signals done.                                                                                                                                     | OQ-88, BJ-375      |
| Host timeout (OQ-76)        | **90 s** instead of 30 s.                                                                                                                                                                                                    | OQ-76, BJ-372      |
| Typo tolerance (CORE-1)     | Only adjacent transpositions and Å/Ä/Ö ↔ A/O.                                                                                                                                                                                | OQ-89, BJ-378      |
| Backups (OPS-4)             | **Later**; documented only.                                                                                                                                                                                                  | OQ-90, owner tasks |
| Invite-link domain (PROD-2) | Not decided yet.                                                                                                                                                                                                             | OQ-91, owner tasks |

Every open finding of this report maps to a story BJ-370 – BJ-410. Findings left out on purpose:
SEC-11 (ban tombstone, needs a legal opinion first) and REV-4 (back catalogue rule, owner later);
both are owner tasks.

---

## Review of work after the audit (2026-12-10)

**Scope.** Five commits by the implementation session: `8e5e6b8` and `3e3c5ec` (Romanian first
names), `a7933d8` (BJ-160, public rooms and Snabbspel), `56ad95b` (BJ-340, Club entitlement,
protocol 9) and `080801b` (BJ-341, monthly Club drops). Three reviewers read the database, the
app and protocol, and the content and docs. The labels are those of this report: **V** means I
re-read the code myself, **R** means a reviewer traced it and I did not. Nothing was run against
a database.

**Not reviewed.** BJ-137, BJ-218 and BJ-219 (pushed between the audit and the review), and
BJ-342, BJ-343, BJ-344 and BJ-368 (pushed during it: leagues, private leagues, streak shields and
Wrapped, protocols 10 to 12).

### High severity

| ID    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                              | Label | Status                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| REV-1 | `get_entitlements` breaks across versions. Protocol 9 made `club` and `clubExpiresAt` required, and the client rejects any answer that does not match exactly. A new client against a database without the Club migration fails the call, and so does an older client against a database with it. The store swallows the error, so a Pro owner silently gets the free limits. No version gate can catch it: every build reports app version `0.1.0`. | V     | Client side fixed in `8ad36b2` (BJ-369). Server side open: see "Database work" item 1.                 |
| REV-2 | A refunded Club purchase leaves permanent free packs. `bj.claim_club_drops` writes each live drop as `pack_<id>` with no expiry. A refund (`REFUND`, or `CANCELLATION` with `CUSTOMER_SUPPORT`) switches off `club` only, so `bj.owned_packs` keeps returning the drops.                                                                                                                                                                             | V     | Open, database only: see "Database work" item 2.                                                       |
| REV-3 | Club was shown to every Swedish player. The live drop appeared as a locked group in the category picker with the note "Ingår i Kubi Club", with no feature flag. Club cannot be bought (BJ-301 is open), the backlog says it is not in the current release, and the published terms say "no subscription".                                                                                                                                           | V     | Fixed in `f512c85` (BJ-367): a client flag `club`, default off. The other session reused it in BJ-368. |

Both fixes have component or unit tests only. Neither was tried in a browser or on a device.

### Database work for the database session

No migration was written for these, by the owner's decision. Each item says what to change and
what a test must prove.

1. **REV-1, older clients.** Builds older than protocol 9 reject the two new keys in the
   `get_entitlements` answer. Options, in order of preference:
   - Send `club` and `clubExpiresAt` only to a client that states its protocol. This needs a new
     request header (for example `x-protocol-version`), sent by the client and read in
     `public.get_entitlements` the way `bj.pre_request` reads `x-app-version`. Check on the web
     build first that the gateway accepts the new header. The app accepts both answer shapes
     since BJ-369, so the server may fall back to the old shape when the header is missing.
   - Or raise `app.json` `version` and `app_config.versions.minVersion` together, so older
     builds get `update_required` instead of a silent failure.
   - Test: an answer without the header has exactly `pro`, `packs`, `allPacks`; with protocol 9
     or later it has all five keys.
   - The same pattern is likely in protocol 12 (`shieldsLeft`, optional, added to an existing
     answer). Not reviewed (H).
2. **REV-2, refunds.** In `bj.apply_entitlement_event` (or `bj.set_entitlement`), when `club` is
   revoked by a refund, set `active = false` on that user's `source = 'club'` pack rows. A normal
   `EXPIRATION` must keep them. `bj.claim_club_drops` uses `on conflict do nothing`, so it must
   also reactivate such rows for a member who subscribes again.
   - Tests: refund after a claim, then `create_room` with a drop category is refused; normal
     expiry keeps the drops; refund then a new purchase gives them back; the job run twice
     changes nothing.
3. **REV-4, back catalogue.** Decide the rule first (see below), then bound the claim in
   `bj.claim_club_drops` by the start of the membership.

### Medium severity

| ID     | Finding                                                                                                                                                                                                                                                                                | Label | What should be done                                                                                                                     |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| REV-4  | One month of Club keeps the whole back catalogue. The claim inserts every drop whose month has started, with no "member since" bound, as permanent rows. ADR 0009 says members keep "the packs released while they were members". "Alla paket" owners also get every live drop.        | V     | Owner decides the rule; then fix the claim or amend the ADR. Add a test for a late joiner.                                              |
| REV-5  | One host who never starts captures all Snabbspel traffic in a language. `quick_play` always picks the fullest public lobby, only the host can start, a lobby stays open while people keep joining, and a player who leaves is sent straight back.                                      | V     | Exclude rooms the caller left recently; auto-start or rotate a full or stale lobby; try the next room before opening a new one.         |
| REV-6  | Blocks only work against the host. `bj.public_rooms_for` and `join_room_inner` check the host only, so a blocked player sitting as a non-host is matched with the person who blocked them. Partly a recorded decision (OQ-77).                                                         | V     | For public rooms, check blocks against every seated member, in both directions. Test both.                                              |
| REV-7  | The purchase webhook ignores subscription extensions and billing grace periods (`SUBSCRIPTION_EXTENDED`, `BILLING_ISSUE`), and `bj.has_club` has no slack after `expires_at`. A paying member can lapse between expiry and the renewal event. ADR 0009 says RevenueCat handles this.   | R     | Check the event semantics in the RevenueCat documentation; handle the events or add a short grace to `bj.has_club`.                     |
| REV-8  | A client cannot tell that a room is public. The host of a Snabbspel room is offered a password and free chat, which the server refuses with a generic error. Someone who joins by a shared code gets no sign that strangers can be matched in.                                         | R     | Add `isPublic` to the room snapshot (a protocol change); hide the two settings and mark the lobby.                                      |
| REV-9  | Romanian first names: the Wikidata list was pasted in, not produced by the documented pipeline, and only one of its two queries is recorded. It has no minimum bearer count, so entries such as "Júnior", "Collins" and "Lee" pass as first names. 83 hand-added names have no source. | R     | Run it through the pipeline with a recorded query and a minimum count; record the source of the hand-added names in `docs/LICENSES.md`. |
| REV-10 | Documents contradict the Club work. PRD §2 and goal G4 still promise one-time pricing only; extended statistics is sold in both Pro and Club; FR-124 does not allow the Home card ADR 0009 plans. BJ-340 and BJ-341 are DONE while their dependency BJ-301 is TODO and names no Club.  | R     | Update the PRD and BJ-301 before Club goes on sale, or record the differences as open questions.                                        |
| REV-11 | Club drops are Swedish only by structure: `club_drops.month` is unique and drop ids carry no language, so a Romanian drop for the same month cannot be added. Nothing exists after January 2027, and each drop needs a release and a migration.                                        | R     | Decide whether Romania gets drops; if so, key drops by month and language before more are written.                                      |
| REV-12 | Half of the paid drop categories relabel free ones on the same word list ("Varm dryck" and "Dryck", "Barrträd" and "Träd"). A broad list also makes the "known word" badge wrong: "Barrträd" accepts oak. Existing packs do the same.                                                  | R     | Owner call on value for money; give narrow categories their own lists or no list.                                                       |
| REV-13 | Test gaps. The `/public` accessibility audit runs with the flag off, so it audits an empty screen. A public-rooms test is titled as covering kicked players and never kicks anyone. No test covers a banned caller, a refund, or a client one protocol version behind.                 | R     | Add the missing cases with the fixes above.                                                                                             |

### Low severity

All R.

- **`quick_play` races.** Losing the last seat opens a new room instead of trying the next one;
  two callers with no open room each create one and never merge.
- **Room budget.** `quick_play` counts against the join budget only, so it can open about 30
  public rooms an hour past the room-creation limit of 10.
- **Free text in "phrases only" rooms.** A public-room host can still add up to three custom
  category names, which strangers see (profanity-filtered only).
- **Reserved names.** New drop names block custom categories with the same name, including the
  January drop a month before it is live.
- **Banned player on `/public`.** The message shows the raw placeholder "{until}".
- **Home card.** Shown to profiles that said "not 13+", and it leads to a dead end.
- **`ownsProduct('club')`.** Falls through to the pack check, so it will misreport the first Club
  purchase poll.
- **Stale documents.** `docs/API.md` does not say that `get_entitlements` now writes;
  `docs/PRIVACY.md` does not mention strangers in public rooms or subscription expiry data; the
  backlog's phase summary and traceability rows are out of date; `docs/COSTS.md` still says
  "one-time Pro and packs".

### What held up

- The public room list returns a room code, counts and settings only: no nicknames or user ids.
- The age gate and the `publicRooms` flag are enforced by a trigger on every seat.
- No entitlement is granted from client state, and the webhook RPC stays service-role only.
- The monthly job is idempotent and correct for Swedish midnight.
- The first-names bundle and the SQL seed hold the same 927 entries.

---

## 1. Executive Summary

Kubi is a real-time "Stad, land, flod" party game for Sweden (Expo app, Supabase backend), built
almost entirely by AI agents in nine days. The engineering discipline is unusually high for the
age of the project: strict TypeScript with zero `any`, a server-authoritative design with
deny-by-default row security, rule parity between TypeScript and SQL through shared test vectors,
and roughly 3,400 automated tests.

**It is not ready to release.** The project has been verified against its own specification and
its own test doubles, and never against reality. The clearest proof is the first finding below.

### The findings that decide the verdict

1. **The app never sends the presence heartbeat the server depends on (APP-1, V).** The server
   marks any player unseen for 300 s as gone and closes a room with no players left; it moves the
   host role after 30 s. `last_seen_at` is only written by `join_room` and `heartbeat`, and the
   string `heartbeat` does not occur anywhere under `app/`, now or in git history. By static
   trace, any lobby or game that lasts more than five minutes is closed under the players. A
   default game lasts about 22 minutes. Not reproduced at runtime; one five-minute play session
   settles it.
2. **Answers and reports are silently lost in normal use (APP-2, APP-3, APP-8/DB-1, V).** Answers
   are sent by a single timer that is only armed once the round is already ending, with no
   handling for the app going to the background. Reports that a player toggled but did not
   confirm with "Klar" before the review timer ran out are discarded by design. Neither loss is
   shown to the player.
3. **The dictionaries cannot carry the daily challenge (OPS-14, V).** Daily answers are valid only
   on an exact match against self-authored lists: 476 Swedish first names, 160 lakes and rivers,
   502 Swedish places. "Yvonne", "Urban", "Utrecht" and "Helgasjön" are absent. Correct answers
   will routinely score zero, with no caveat shown.
4. **Nothing has run on a real device or real backend in an automated way (V/N).** The end-to-end
   flows have never executed, the latency test is "Not yet run", device performance is
   unmeasured, and the usage alert, keep-alive and weekly health jobs are no-ops until secrets are
   set.
5. **There are no backups and no migration deployment path (OPS-3, OPS-4, R).** Fifty-nine
   migrations were applied to the live project by hand. A project loss destroys profiles, stats
   and entitlements, and bricks every installed build because the backend URL is compiled in.
6. **Scope ran ahead of validation (V).** Web play, a full Romanian market, paid packs, seasons,
   extended stats and school content were built although the PRD schedules them for v1.1 or v2,
   while the MVP exit criteria remain unmet and every owner release task is still open.

No critical or high-severity security vulnerability was found. Authorization, row security,
answer secrecy and the purchase webhook are sound. The weak side is abuse control.

### Ratings (0 to 10)

| Area                      | Score | Basis                                                                                                                                        |
| ------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture              | 7     | Coherent, small, no server process to run. Missing presence layer in the client; full-snapshot fan-out; one-transaction sweep.               |
| Code quality              | 8     | 0 `any`, 0 `@ts-ignore`, 0 TODO, small files, typed errors. Lint and typecheck pass (V).                                                     |
| Technical correctness     | 4     | Rules match the spec line for line, but the client-server contract is broken (APP-1) and the round loop loses data (APP-2, DB-1).            |
| Performance               | 6     | Sensible message budget and virtualised lists. The 50-player target, latency and device performance are all unmeasured.                      |
| Maintainability           | 6     | Strong conventions. About 185 plpgsql functions over 59 migrations with no consolidated schema; a quality gate that fails on the owner's OS. |
| Security                  | 6     | No critical or high issue; solid authorization and RLS. Abuse layer is bypassable; several guarantees are proven only against test shims.    |
| Testing maturity          | 5     | Large, honest unit and SQL suites. No test crosses the real client-server boundary, which is exactly where the worst defect sits.            |
| Product vision            | 6     | Sharp original thesis, diluted by a second market, web and a subscription idea before the first user. Weak paid hook.                        |
| Feature completeness      | 7     | Nearly every MVP requirement exists in code, plus later-phase extras. Gaps: verified deep links, dictionary quality, image share card.       |
| UX/UI                     | 5     | Judged from code and wireframes only. Good states and accessibility groundwork; long onboarding, slow review pacing, no way out of a game.   |
| Overall product readiness | 3     | No evidence of a completed real-device game; trademark, package id, prices, store listing, testers and legal address are all still open.     |

### Readiness verdict

| Dimension                   | Verdict                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------- |
| Overall technical readiness | **NEEDS MAJOR IMPROVEMENTS**                                                                            |
| Overall product readiness   | **NEEDS MAJOR IMPROVEMENTS**                                                                            |
| Security readiness          | **NEEDS MINOR IMPROVEMENTS** for a friends-only launch, conditional on the live-project checks in §13.6 |
| Production readiness        | **NOT READY**                                                                                           |

---

## 2. Project Overview and Audit Scope

### 2.1 What the project is

| Item      | Value                                                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| Product   | Real-time categories word game for friends: a letter is drawn, players fill one answer per category, peers review.    |
| Brand     | Renamed "Kubi" on 2026-12-05; repository, package id, URL scheme and web path still say "Bokstavsjakt".               |
| Client    | Expo SDK 58, React Native 0.88, Expo Router, Zustand. Android first; a web build is deployed to GitHub Pages.         |
| Backend   | Supabase: Postgres RPCs (plpgsql), row-level security, Realtime broadcast, anonymous auth, `pg_cron`, 1 Edge Function |
| Shared    | `packages/game-core` (rules), `packages/protocol` (zod schemas), `packages/content` (categories, dictionaries)        |
| Process   | Trunk-based on `main`, no pull requests, one backlog story per push, TDD, a 14-step local gate (`npm run verify`)     |
| Authors   | 194 commits by "Claude", 1 by the owner                                                                               |
| Backlog   | 161 stories: 134 done, 7 in progress, 20 to do                                                                        |
| Cost goal | $0 per month infrastructure                                                                                           |

### 2.2 Size (tracked files, V)

| Area                              | Lines  |
| --------------------------------- | ------ |
| `app/src` (of which tests 10,785) | 28,977 |
| `supabase/migrations` (59 files)  | 8,200  |
| `supabase/tests` (55 files)       | 11,191 |
| `packages/content/src`            | 3,131  |
| `packages/game-core/src`          | 1,237  |
| `packages/protocol/src`           | 814    |
| `scripts` (bespoke checks)        | 2,571  |
| `docs` (Markdown)                 | 9,211  |

### 2.3 Method

1. **Discovery.** I read the PRD in full, the open-questions log, the existing security review,
   the capacity, cost and release documents, all eight CI workflows, the root and app manifests
   and the backlog status of every story.
2. **Track reviews.** Six independent read-only reviews ran in parallel: rules and protocol;
   backend security; backend correctness and concurrency; app engineering; product and UX;
   operations, content and compliance. Each reported what it read and what it did not.
3. **Verification.** I re-traced the most serious claims in the code myself (label V) before
   accepting them, and downgraded the rest to R or H.
4. **Execution.** I installed dependencies and ran every step of the quality gate that can run
   without a database, plus `npm audit` and `npm outdated`.

### 2.4 What was executed (V)

Environment: Windows 11, Node 22.23.1, no local Postgres, Docker daemon not running.

| Step                               | Result                 | Note                                                                                       |
| ---------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| ESLint, 0 warnings                 | Pass                   |                                                                                            |
| Typecheck, all workspaces          | Pass                   |                                                                                            |
| Secret scan (working tree)         | Pass                   |                                                                                            |
| i18n, backlog, deps, cost, privacy | Pass                   |                                                                                            |
| knip (unused exports)              | Pass                   |                                                                                            |
| Prettier check                     | **Fail**               | Every file flagged. Checkout is CRLF (`core.autocrlf=true`), repo has no `.gitattributes`. |
| `check-docs`                       | **Fail**, 164 problems | Heading detection breaks on CRLF.                                                          |
| `check-web`                        | **Fail**, 2 problems   | CSP hash computed over CRLF; Windows path separators.                                      |
| Check-script tests                 | **Fail**               | Expected `web/...`, got `web\...`.                                                         |
| `game-core` tests                  | 603 of 603 pass        |                                                                                            |
| `protocol` tests                   | 439 of 439 pass        |                                                                                            |
| `content` tests                    | 1,377 of 1,380 pass    | 3 "file is up to date" comparisons fail on every line: consistent with line endings.       |
| `pipeline` tests                   | 32 of 33 pass          | Same kind of comparison.                                                                   |
| `app` tests                        | 976 of 979 pass        | 3 tests exceed the 5 s timeout; 2 still time out when run alone. No assertion failed.      |
| `supabase` SQL tests               | **Not run**            | Needs Postgres 16. This is the largest suite and the one that guards the server.           |
| `npm audit`                        | 0 high, 0 critical     | 24 moderate, mostly the Jest and Expo toolchain through `glob` and `minimatch`.            |

I could not check CI status on GitHub (no `gh` CLI), so whether `main` is green there is **N**.

### 2.5 Not inspected

- Runtime behaviour on any device, emulator or browser.
- The live Supabase project, GitHub settings, Play Console, RevenueCat, Sentry and PostHog.
- About 60 app test files, about 45 SQL test files (names only), most protocol fixtures.
- App components other than the main screen of each folder; theme files in depth.
- Migrations for `ensure_profile`, `update_profile`, custom categories, category sets, packs,
  blocks and admin were read by the security reviewer but not by the correctness reviewer.
- Third-party licence notices for npm packages on the in-app licences screen.
- Visual design quality. No screenshot or build was examined.

---

## 3. Overall Project Assessment

### 3.1 What is genuinely good

These were checked, not assumed.

- **Server authority is real (R, parts V).** Clients cannot write any table. Every RPC derives the
  caller from the JWT, never from the payload, and checks strict payload keys. No IDOR was found
  across 38 RPCs.
- **Answer secrecy holds (R).** Other players' answers are unreadable until review on every path
  traced: row policies, column grants, snapshots, broadcasts, `get_review`.
- **Rule parity is real (R).** `supabase/tests/rules.test.ts` runs every case of every shared JSON
  vector file against the SQL implementation. Swedish Å, Ä and Ö cannot be folded by a data
  mistake: the language loader refuses a definition that folds an alphabet letter.
- **The realtime budget was designed, not hoped for (V of the document, R of the test).** Review
  progress is coalesced to ten events per category; a 50-client simulation counts 93 messages
  per client per round against a budget of 300.
- **Privacy groundwork is above average (R).** Consent-gated telemetry that is a no-op without
  keys, an Article 30 record tied to a schema test, working export and delete RPCs, EU region.
- **Code hygiene (V/R).** Lint and typecheck pass; zero `any`, zero `@ts-ignore`, zero TODO, zero
  `console.*`, zero non-null assertions in the app.

### 3.2 The systemic weakness

The project measures conformance, not behaviour. Three patterns recur.

1. **Each side is tested against its own double.** SQL tests call `heartbeat` themselves; app
   tests fake the Supabase client. Both suites pass while the contract between them is broken
   (APP-1). The only test that would cross the boundary, the Maestro flow, has never run, and its
   bot player does not send heartbeats either.
2. **Tests pin the specification, including its mistakes.** Dropping unconfirmed reports is
   asserted by a test (`submit-reviews.test.ts:189-207`). "Ett äpple is not valid for E" is a
   vector. The silent `too_late` status is asserted by `RoundScreen.test.tsx`.
3. **Process checks stand in for outcomes.** The gate verifies that a backlog row exists, that a
   document has certain headings, that a dependency has a table row. Meanwhile the backlog header
   is stale by 27 keys, the security review marks a fix as done that is bypassable, and several
   documents describe workflows that do not exist.

One hundred per cent coverage, 134 "DONE" stories and a green gate are true statements that say
little about whether four friends can finish a game.

### 3.3 Velocity as a risk

Fifty commits landed on a single day. With trunk-based pushes, no pull requests, CI that cancels
superseded runs, and a web deployment that fires on every app push without waiting for CI,
there is no point at which a human or a gate sees a change before it reaches the production web
client.

---

## 4. Technical Architecture Assessment

### 4.1 Shape

```text
Expo app ── RPC (HTTP) ──► PostgREST ──► pre_request hook ──► plpgsql RPC ──► tables (RLS)
   ▲                                                             │
   └──────── Realtime broadcast (room:<id>, server-sent only) ◄──┘
pg_cron: sweep (1 min) · daily (hourly) · retention · usage · budget prune
Edge Function: RevenueCat webhook ──► apply_entitlement_event (service role)
```

### 4.2 Assessment by concern

| Concern                | Assessment                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Separation of concerns | Good. Pure rules, schemas, content, server and app are separate workspaces with clear ownership.                                                                                                             |
| Server design          | Good core. One row lock on `rooms` serialises every mutation; `unique (room_id, number)` prevents a double round. The state machine is small and vector-tested (R).                                          |
| "No server process"    | Sound for cost, but it moves liveness to clients and a minute sweep. That makes the heartbeat non-optional, and it was not built (APP-1).                                                                    |
| Client state           | Pure reducer with version rules and a stale-snapshot guard (R). But one singleton room store is shared by per-route connections with no room-id guard (APP-7, R).                                            |
| Data flow              | Every state change and every RPC reply carries the full room snapshot: about 72 kB at round results for 50 players by the project's own measurement. Simple, but egress-heavy (H1 in §6).                    |
| Duplicated rules       | `scoreCategory`, `decideValidity`, `groupDuplicates`, `nextState` have no production caller in the app (R). The TypeScript rules exist to keep SQL honest. Acceptable, but every vector gap is a parity gap. |
| Protocol evolution     | Fragile. Responses and events are parsed with strict schemas on the client (V), so any additive server field breaks every installed build (CORE-4).                                                          |
| Database modelling     | Reasonable keys and natural-key idempotency (R). Several tables grow without bound (DB-10, R) and there is dead schema (`idempotency_keys`, `is_connected`, `idleCloseSeconds`) (DB-11, R).                  |
| Dependency management  | Conservative and justified. No ad, tracking or LLM dependency. One register file per dependency.                                                                                                             |
| Environments           | One production project, no staging (ADR-0004). The E2E plan needs a second free project that the organisation does not have (R).                                                                             |

### 4.3 Decisions likely to cause trouble

| ID     | Decision                                                             | Why it will hurt                                                                                                                            | Alternative                                                                                                   |
| ------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ARCH-1 | Strict parsing of server responses and events on the client (V)      | No additive server change is possible without a forced update of every installed app. Protocol is already at version 7 after nine days.     | Strict for requests; tolerant (strip unknown keys, ignore unknown event types and enum values) for responses. |
| ARCH-2 | All server logic in plpgsql, 59 migrations, no consolidated schema   | About 35 functions are redefined, some four times as full copies. The current behaviour of a function requires finding its last definition. | Squash to one baseline before launch; keep functions in per-function files regenerated into migrations.       |
| ARCH-3 | The backend URL is compiled into the app                             | A lost or paused-and-unrecoverable project bricks every install; the runbook's recovery step cannot reach old clients (OPS-4, R).           | Fetch the backend endpoint from a small static config file with a compiled fallback.                          |
| ARCH-4 | Timing derived from transaction-start time and a client clock offset | Grace shrinks by lock waits (DB-13, R); the client margin is eaten by downlink latency (APP-4, R).                                          | `clock_timestamp()` after taking the lock; round-trip midpoint clock sync; server-side slack.                 |
| ARCH-5 | Full-snapshot fan-out for every event                                | Bytes, not message counts, become the binding free-tier limit for large rooms (H).                                                          | Send deltas for chat, reactions and progress; full snapshot only on state change or resync.                   |
| ARCH-6 | Peer validity computed per answer, not per duplicate group           | Identical answers can receive different verdicts (CORE-6, V).                                                                               | One verdict per duplicate group.                                                                              |

### 4.4 Unnecessary complexity

Roughly a third of the SQL and most of the function redefinitions serve Romanian rooms, the
per-country daily challenge, seasons, packs, extended statistics and feature flags (R). None of it
is needed for a first Swedish release. The core loop itself is lean. See §11.

---

## 5. Code Quality and Technical Correctness

### 5.1 Code quality

| Aspect           | Finding                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Readability      | Good. Small files (largest app screen 500 lines), consistent naming, comments state constraints, not narration.                                                        |
| Type safety      | Very good. Strict mode with `noUncheckedIndexedAccess`; about 50 `as` casts in the app, mostly narrowing `unknown` (R).                                                |
| Error handling   | Typed error codes with copy for each. But about 29 silent `catch` sites in the app (R), several on paths where the user needs to know (APP-3, APP-6, APP-10).          |
| Duplication      | Minor in the app (timer bar and `formatClock` duplicated; `codeOf` declared three times) (R). Significant in SQL (full-copy function redefinitions) (R).               |
| Dead code        | `packages/protocol/src/parse.ts` helpers have no app caller; the app reimplements them (R). `neverFold` is validated but never read. Dead tables and config (DB-11).   |
| Consistency      | Swedish leaks into "per-language" code: `defaultSettings('ro')` returns Swedish categories; preset keys on the wire are Swedish (`snabb`, `mycket_lugn`) (CORE-10, R). |
| Async discipline | Generation guards and coalesced fetches in the connection (R). `advance_room` is fired by every client at the same instant with no jitter (APP-10, R).                 |

### 5.2 Correctness findings

Severity scale: CRITICAL, HIGH, MEDIUM, LOW.

#### APP-1 · CRITICAL · V · The client never sends `heartbeat`

- **Evidence.** `grep -ri heartbeat app/` returns nothing, in source, tests and E2E; `git log -S`
  shows it never existed. `last_seen_at` is written only at
  `20261202120000_bj_join_room.sql:75,102-108` and `20261202140000_bj_presence.sql:97`.
  `bj.check_presence` (`presence.sql:22-80`) runs in `advance_room`
  (`20261203200000_bj_game_loop.sql:379`) and in the minute sweep
  (`20261205123100_bj_sweep_rooms.sql:22`). It marks members unseen for `reconnectSeconds`
  (300) as left with reason `timeout`, closes a room with nobody left, and moves the host role
  when the host is unseen for `hostTimeoutSeconds` (30).
- **Failure.** Five minutes after each player joined, the next sweep or `advance_room` times that
  player out. When all are gone the room closes. In a lobby older than 30 s, a newly joined
  friend is the only player "seen within 30 s" and takes the host role.
- **Why it was missed.** SQL tests call `heartbeat` directly. App tests fake the backend. The E2E
  bot does not send it, and the flow is one short round.
- **Fix.** A 10 s heartbeat inside the room connection hook; stop in background, beat immediately
  on foreground; use the response for clock sync and for detecting a version gap.
- **Stopgap.** `reconnectSeconds` and `hostTimeoutSeconds` are in `app_config`; raising them
  hides the symptom without a release, at the cost of disabling disconnect detection.
- **Verify.** Play one game longer than five minutes on two devices. Add an integration test that
  drives the real client code against the SQL harness with the clock advanced past 300 s.
- **Status (2026-12-10).** Fixed in `599ebd2` (BJ-363); unit tests only, not yet proven on
  devices. See "Remediation status".

#### APP-2 · HIGH · V · Answers are lost when the app is not in the foreground at the deadline

- **Evidence.** `app/src/screens/round/useAnswerSubmission.ts:47-56`: a single `setTimeout`,
  armed only when the state is already `COLLECTING`. No `AppState`, `BackHandler` or
  navigation-removal hook exists in the answer path (the only `AppState` users are analytics and
  the room store).
- **Failure.** A call, a notification, a hidden browser tab or the Android back button during the
  last seconds of a round. On return the state is `VALIDATING`, the submit returns `too_late`,
  and the player scores zero for the round. This is the documented incident of OQ-60 by another
  route.
- **Related (R).** Retry backoff is 500 ms, 1 s, 2 s against one second of remaining grace, so
  "retry until acknowledged" (NFR-REL-1) fits at most one retry.
- **Fix.** Flush the draft when the app leaves the foreground and when the route is removed; arm
  the timer from the round deadline during `ANSWERING` too; let the server accept an upsert until
  grace so an early flush is not final.
- **Status (2026-12-10).** Partly fixed in `53dad8a` (BJ-366): background flush and the deadline
  timer are in; route removal and the server upsert are not. See "Remediation status".

#### APP-3 · HIGH · R · The loss is silent

`too_late` and `failed` are rendered only by the STOPP overlay, which is mounted only in
`COLLECTING`; the verdict normally arrives in `VALIDATING`, and the draft is deleted. A test
asserts the status only. Fix: a banner in validation and results when the last submission failed.

#### DB-1 / APP-8 · HIGH · V · Reports not confirmed with "Klar" are dropped at the timer

- **Evidence.** `20261204213000_bj_submit_reviews.sql:47-61` advances the room first, then
  returns `too_late` for a closed category; reports are inserted only on a fresh "done". On the
  client, `Validation.tsx:131` sends only from the button (`:218`), although its own docstring
  (`:33`) says the timer also sends.
- **Failure.** With a 10 to 20 s review timer, a player marks two wrong answers and the timer
  runs out. The category closes with zero reports and the wrong answers score 10.
- **Fix.** Decouple reporting from "Klar" (send each toggle, or accept reports for the
  just-closed category for two to three seconds and decide validity after that).

#### APP-5 · HIGH · V · A closed room shows an endless loading screen

`RoomScreen.tsx` routes every non-`LOBBY` state to `RoundScreen`, whose `default:` branch renders
the "loading" state (`RoundScreen.tsx:94-95`). The server broadcasts `CLOSED` on host close and
idle close. Guests sit on a spinner with no button. Fix: treat `CLOSED` as the "room closed"
error state.

#### APP-4 · HIGH · R · The one-second submit margin is eaten by clock-offset error

The clock offset is `server − localNow` at receipt, so downlink latency is baked in, and every
snapshot overwrites it instead of keeping the best sample. With the PRD's own 500 ms p95
broadcast budget, about half the margin is gone before the request starts.

#### CORE-1 · HIGH (specification defect, faithfully implemented) · V · Typo tolerance merges distinct real words

- **Evidence.** `packages/game-core/src/match.ts:41`: answers of six or more code points at
  edit distance 1 are "the same".
- **Failure.** "Island" and "Irland" (category Land, letter I). "Lärare" and "Läkare". "Martin"
  and "Martina". Through connected components, "Martin", "Martina" and "Marina" form one group.
  Two players with different correct answers each get 5 instead of 10, with no appeal.
- **Fix.** Do not merge when both forms are known words in the category dictionary, or restrict
  tolerance to transpositions and Å/Ä/Ö-versus-A/O substitutions. Add these cases as vectors.

#### CORE-6 · MEDIUM · V · Identical answers can get different verdicts

`scoring.ts:41-44` groups only valid answers and `validity.ts` decides per answer while ignoring
self-reports. Two players both write "Lund"; one reports the other. Result: `[10, 0]`, or
`[15, 0]` with the sole-survivor bonus, instead of `[5, 5]`. Reporting your duplicate partner is
rewarded. A test vector pins this. Whether the review UI lets a player report one member of a
group was not traced end to end (H).

#### CORE-3 · MEDIUM · V · Article stripping feeds the first-letter rule

`answer.ts:35` applies `normalize`, which removes a leading "en", "ett" or "the", before checking
the first letter. PRD §6.5 says article removal is "for comparison only". "The Who" is
automatically invalid for T; "En man som heter Ove" for E; Romanian "O noapte furtunoasă" for O.
These are not reportable and the host override cannot rescue them. Fix: accept the round letter on
either form.

#### DB-2 · MEDIUM · R · Disconnected players count as eligible reviewers for up to five minutes

Eligibility filters only on `left_at is null`. In a three-player room where one app has died, one
report out of two eligible is a tie and nothing can be invalidated. Every review screen also
waits out its full timer.

#### CORE-5 · MEDIUM · V (schema), R (server side) · Nickname length mismatch can break a room

`shared.ts:96` bounds a player's nickname at 32 UTF-16 units; the server allows 16 code points
and appends `#2` for duplicates (`bj_join_room.sql:44-46`). Sixteen astral emoji are 32 units;
with the suffix, 34. Combined with strict response parsing, every member's snapshot would fail.

#### CORE-2 · MEDIUM · R · Invisible characters defeat duplicate detection

No removal of format or control characters in `sanitizeAnswer` or `normalize`, in TypeScript or
SQL, although nicknames reject them. "Oslo" and "Os&#8203;lo" (zero-width space) look identical and
both score 10.

#### Other correctness findings (R unless marked)

| ID      | Sev    | Finding                                                                                                                                                         |
| ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DB-3    | MEDIUM | (V of structure) The minute sweep locks every open room inside one transaction; it can stall or deadlock with client RPCs through the single `usage_daily` row. |
| APP-7   | MEDIUM | Singleton room store without a room-id guard: opening a second room while the first route is alive lets snapshots from one replace the other.                   |
| APP-9   | MEDIUM | No Android back or process-death handling in the room route; back in the lobby leaves without `leave_room`.                                                     |
| APP-12  | MEDIUM | No `onAuthStateChange`; a revoked refresh token leaves the session "ready" while every RPC fails. Identity lives only in AsyncStorage; no account linking.      |
| DB-12   | LOW    | `submit_answers` does not re-check the round state after waiting for the lock.                                                                                  |
| DB-13   | LOW    | STOPP's 3 s grace shrinks by the lock wait because the deadline uses transaction-start time.                                                                    |
| DB-14   | LOW    | Only the client prevents a duplicate host request from skipping round results (`expectedVersion` is optional).                                                  |
| DB-15   | LOW    | `press_stop` and `host_override` can apply a due transition and then roll it back by raising.                                                                   |
| DB-16   | LOW    | Leaving or kicking does not re-check "all done"; the screen waits for the timer.                                                                                |
| DB-17   | LOW    | The daily challenge has no grace at midnight: open at 23:59, submit at 00:00:30, attempt lost.                                                                  |
| DB-18   | LOW    | An entitlement event for a missing profile is recorded as processed, so the retry is treated as a duplicate.                                                    |
| CORE-7  | LOW    | The state-machine guard allows `stop` in a time-only room; the stop rule is enforced elsewhere.                                                                 |
| CORE-12 | LOW    | After the letter pool is exhausted the last letter can repeat immediately.                                                                                      |
| CORE-8  | LOW    | `docs/API.md` and the schemas disagree in four places (merge semantics, `expectedVersion`, nullable settings, daily day boundary).                              |
| CORE-9  | LOW    | The protocol version gate hashes JSON Schema only, so changes to length limits and alphabets do not force a version bump.                                       |

---

## 6. Performance and Scalability

No performance measurement exists for the real system. Everything below is analysis.

| Topic                   | Assessment                                                                                                                                                                                                                                             | Label |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| Realtime message budget | Designed and simulated: 93 messages per client per 50-player round against a budget of 300.                                                                                                                                                            | R     |
| Capacity model          | Arithmetic reproduces. But chat is budgeted for 15 s of results only, while chat is allowed in every state except answering; at the 1 event/s room cap, validation can add 100+ messages per client per round. "Worst case 185" is not the worst case. | R     |
| Counting rule           | Whether Supabase counts a broadcast once or once per recipient is an assumption the document itself flags.                                                                                                                                             | N     |
| STOPP latency           | Target p95 ≤ 500 ms. `docs/CAPACITY.md` says "Not yet run".                                                                                                                                                                                            | V     |
| Egress                  | Full snapshots on every event; my reviewer's estimate is over 100 MB per 50-player game, which would exceed the free plan's egress before the message quota.                                                                                           | H     |
| Review grouping         | `get_review` recomputes duplicate groups per caller with an all-pairs edit distance and no length pre-filter: 1,225 pairs per category per client per screen at 50 players. The load test never calls `get_review` and uses mostly short words.        | R     |
| Per-request overhead    | The request budget adds four selects and two upserts to every RPC, including pure reads, and serialises one user's parallel requests on a counter row.                                                                                                 | R     |
| Daily challenge         | Finalisation loops over users and recomputes all totals per user: quadratic in players inside one cron transaction. Fine at hundreds of players.                                                                                                       | R     |
| `advance_room` herd     | Every client calls it 300 ms after each deadline with no jitter: 50 concurrent room-locking calls, each returning a full snapshot.                                                                                                                     | R     |
| Client rendering        | Lists are virtualised and the clock tick is isolated. `RoomScreen` selects the whole room data, so each chat or progress event re-renders the phase screen.                                                                                            | R     |
| Startup                 | Dictionaries total 92 kB (sv) and 57 kB (ro) and are indexed lazily (V of sizes). No cold-start measurement exists.                                                                                                                                    | N     |
| Unbounded growth        | `cron.job_run_details` is never pruned (V: no delete in migrations), about 1,500 rows a day. `request_counts` keeps minute buckets for two days. `answer_frequency` and `daily_stats` grow forever. Stale anonymous users are never purged.            | R     |

**Realistic ceilings on the free plan (my arithmetic from the project's own numbers).**

- 200 concurrent connections is 20 ten-player rooms or 4 fifty-player rooms at once.
- 2 million messages a month at about 324 messages per player per four-player game is about
  6,200 player-games. At six games per user per month that is roughly 1,000 monthly active
  players, not the 50,000 the auth limit suggests.

I do not recommend scaling infrastructure. I recommend measuring: one byte-counted simulated
50-player game, the latency script against the real project, and one cold start on a mid-range
phone. If the 50-player room cannot be shown to work, lower the Pro limit rather than add
infrastructure.

---

## 7. Maintainability and Technical Debt

### 7.1 Could another developer take this over?

Partly. The TypeScript is easy to enter. The SQL is not: the behaviour of the server is the sum of
59 files applied in order, and the documents that should orient a newcomer are large and partly
wrong.

| ID      | Sev    | Finding                                                                                                                                                                                                                                     | Label |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| MAINT-1 | HIGH   | The quality gate fails on the owner's Windows machine: no `.gitattributes`, CRLF checkout, POSIX path assumptions in the check scripts and their tests. In practice only the agents' Linux container can run the binding gate.              | V     |
| MAINT-2 | MEDIUM | No consolidated schema. About 35 functions are redefined; `export_my_data` four times, `room_public_snapshot` three times, each as a full copy.                                                                                             | R     |
| MAINT-3 | MEDIUM | Documentation drift. Backlog header says 134 stories and next key BJ-336; there are 161 up to BJ-362 (V). PRD is still v1.1 "Bokstavsjakt" with Romanian and web as v2. Security review predates nine migrations.                           | V/R   |
| MAINT-4 | MEDIUM | Documents reference automation that does not exist: a migration workflow and a release smoke test (ADR-0004, ADR-0006, `RELEASE.md` row 4, restore runbook).                                                                                | R     |
| MAINT-5 | MEDIUM | 2,571 lines of bespoke check scripts to maintain. Several are ceremony: `check-backlog`, `check-docs`, `check-deps`, `check-cost` and `check-privacy` test for the presence of rows, headings and names.                                    | R     |
| MAINT-6 | LOW    | Half-done rename: user-visible text says Kubi; repository, npm scope, package id, URL scheme, web path and README say Bokstavsjakt. Deliberate (OQ-62), but it is debt with a deadline: the package id is permanent after the first upload. | V     |
| MAINT-7 | LOW    | Three app tests time out at Jest's 5 s default on this machine; first-test cold start is not budgeted.                                                                                                                                      | V     |
| MAINT-8 | LOW    | Dead schema and configuration (DB-11); `parse.ts` unused by the app; mixed relative and alias imports.                                                                                                                                      | R     |

### 7.2 Refactoring priorities

1. Make the gate portable (`.gitattributes` with `* text=auto eol=lf`, path-separator fixes).
2. Squash migrations into one baseline before the first store release, while no user data exists.
3. Delete or flag off unlaunched feature code paths (§11) so the maintained surface matches the
   product actually shipped.
4. Replace presence-of-text checks with two or three behavioural checks (§14).

---

## 8. Product Vision and Strategy Assessment

Market statements in the PRD ("nobody owns the Swedish market", install counts of competitors)
are **PRD claims, unverified**. The repository contains no evidence of user demand: no interviews,
no waitlist, no playtest notes.

### 8.1 Vision

The original thesis is clear and defensible: a Swedish-first categories game for friends, with
correct Å/Ä/Ö, no ads and a fair one-time price. The implementation has drifted from it.

| Vision statement (PRD)                  | What the repository shows                                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Android MVP in Swedish                  | A web build deployed to production, a Romanian market with its own library, dictionaries, daily challenge and store listing. |
| "Web is v2", "Romanian is v2 (Could)"   | Both built in week two. Protocol bumped to version 7.                                                                        |
| "60 seconds from install to playing"    | Language screen, up to three intro cards, nickname, age and consent before the parked invite resumes (R).                    |
| Family persona, "kids 10+ with parents" | Store listing says 13+ and "not designed for children under 13", while the app has an explicit under-13 path (R).            |
| "Real Swedish dictionaries"             | Self-authored lists; the Wikidata step has never been run for Swedish (R).                                                   |
| One-time Pro, no subscriptions          | A "Club" subscription epic (29 kr a month) is in the backlog.                                                                |

### 8.2 Value proposition and differentiation

- **Real differentiators:** Swedish letters handled properly, no ads, peer review with duplicate
  grouping. These are implemented.
- **Claimed but not delivered:** dictionary quality and "Swedish content depth" (see §9.3).
- **The paid hook is weak (assessment, not evidence).** The MVP personas are groups of ten or
  fewer. "Up to 50 players" is a feature for the office and classroom personas that the PRD
  schedules for v2, and it is the feature that consumes the scarcest free resource. The limits a
  friend group actually meets are three custom categories and saved sets.

### 8.3 Adoption barriers

1. **Cold start.** The core is multiplayer-only and friends-only. A person who installs alone gets
   a daily challenge that mis-scores and a practice mode. There are no bots.
2. **The invite funnel is broken.** Verified App Links are impossible on a project path of a
   shared `github.io` domain (OQ-55); `assetlinks.json` still holds `TODO-DIRECTOR` (V). Every
   invite lands on a web page first, under the old brand name, on a personal GitHub domain.
3. **Onboarding length** for an invited guest.

### 8.4 Sustainability

One-time revenue against recurring cost requires perpetual acquisition (numbers in §15.3). The
owner is also the moderator, the support desk, the data controller and the release manager, with
no staging environment and, as built, two markets. That load is the real constraint.

---

## 9. Feature-by-Feature Validation

"Built?" reflects code that a reviewer opened, not a working feature on a device. With APP-1
unresolved, no multiplayer feature can be called working.

### 9.1 Feature table

| Feature                                 | PRD phase | Built? | Problem it solves                 | Verdict                           | Reason                                                                                          |
| --------------------------------------- | --------- | ------ | --------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- |
| Onboarding and identity                 | MVP       | Yes    | Start without an account          | SIMPLIFY                          | Five steps, up to seven screens before play.                                                    |
| Age gate                                | MVP       | Yes    | Protect minors from free chat     | REDESIGN                          | Under-13 path contradicts the 13+ listing; store-policy exposure (OPS-16).                      |
| Consent dialog                          | MVP       | Yes    | Lawful analytics                  | KEEP                              | Consider asking after the first game. Fix APP-6.                                                |
| Home                                    | MVP       | Yes    | Entry point                       | SIMPLIFY                          | Country switch and store tile compete with "create" and "join".                                 |
| Create room and settings                | MVP       | Yes    | Host control                      | REDESIGN                          | About 13 controls on one flat form; no one-tap start with defaults.                             |
| Category picker, custom, saved sets     | MVP       | Yes    | Personalisation                   | KEEP                              | The most credible paid value.                                                                   |
| Join by code, link, QR, password        | MVP       | Partly | Get friends in fast               | FIX (P0)                          | Links cannot open the app directly (OQ-55).                                                     |
| Lobby and host controls                 | MVP       | Yes    | Gather and manage players         | KEEP                              | Broken by APP-1 after five minutes.                                                             |
| Host migration, reconnect, late join    | MVP       | Server | Resilience                        | KEEP                              | Server logic exists; client never feeds it (APP-1). Late join at 0 points is a poor default.    |
| Letter reveal                           | MVP       | Yes    | Shared moment                     | KEEP                              |                                                                                                 |
| Answering and STOPP                     | MVP       | Yes    | Core play                         | FIX (P0)                          | APP-2, APP-3, SEC-3. No way to leave mid-game.                                                  |
| Peer validation                         | MVP       | Yes    | Decide validity without a referee | REDESIGN                          | Pacing, threshold and dropped reports (§9.2).                                                   |
| Host override                           | v1.1      | Yes    | Break ties                        | KEEP                              | The only tie-breaker in two- and three-player rooms; consider default on there.                 |
| Round results, game over, rematch       | MVP       | Yes    | Closure                           | KEEP                              | APP-5 on closed rooms.                                                                          |
| Share card                              | MVP       | Partly | Organic reach                     | KEEP                              | Text only by owner decision; an image card is the cheapest acquisition lever.                   |
| Quick phrases and reactions             | MVP       | Yes    | Safe social                       | KEEP                              |                                                                                                 |
| Free-text chat                          | MVP       | Yes    | Banter                            | POSTPONE (flag off)               | Raises the moderation duty for a solo owner on day one.                                         |
| Report, block, auto-mute, admin runbook | MVP       | Yes    | Store-policy compliance           | KEEP, FIX                         | Auto-mute is weaponisable (SEC-2).                                                              |
| Daily challenge, leaderboard, streak    | MVP       | Yes    | Solo retention                    | POSTPONE until dictionaries exist | Mis-scores correct answers; rarity inert at launch scale (§9.3).                                |
| Solo practice                           | MVP       | Yes    | Something to do alone             | KEEP                              | Its copy honestly says the word list is incomplete.                                             |
| Local reminders                         | MVP       | Yes    | Streak retention                  | KEEP                              | Sensible $0 choice (ADR-0005).                                                                  |
| Settings, export, delete                | MVP       | Yes    | Control and GDPR                  | SIMPLIFY                          | About 20 rows. No web deletion URL for the store listing.                                       |
| Store, Pro, restore                     | MVP       | Yes    | Revenue                           | KEEP                              | Never exercised with real products (BJ-301 open).                                               |
| Paid packs                              | v1.1      | Yes    | Extra revenue                     | POSTPONE (flag off)               | Six products before any demand signal; many pack categories have no dictionary.                 |
| Seasons                                 | v1.1      | Yes    | Timeliness                        | KEEP                              | Cheap; December launch window.                                                                  |
| Extended statistics                     | v1.1      | Yes    | Pro value                         | POSTPONE                          | Weak value; feeds an unbounded table (DB-10).                                                   |
| School packs                            | v2        | Partly | Classroom use                     | REMOVE from the build             | No class mode exists; strengthens the under-13 contradiction.                                   |
| Romanian market and country switch      | v2        | Yes    | Second market                     | POSTPONE (hide)                   | Leaks a language screen and country controls into the Swedish experience.                       |
| Web play                                | v2        | Yes    | Join without installing           | KEEP hidden until tested          | Valuable friction reducer, but deployed to production untested, without CSP or policy coverage. |
| Recent rooms                            | v1.1      | Yes    | Quick rejoin                      | KEEP                              | Currently the only way back after process death (APP-9).                                        |

### 9.2 Game-design critique

- **The report threshold fails at both ends.** In a two-player room one report invalidates, so
  each player has a veto. In a 50-player room, 25 of 49 reviewers must actively report within 20
  seconds while reading up to 50 answers; in practice everything stays valid.
- **Pacing.** Defaults give 90 s of play, 3 s grace, 8 × 20 s of review and 15 s of results:
  about 268 s per round, one third of it play, about 22 minutes for five rounds. A review screen
  advances early only when every eligible reviewer has pressed "Klar", so one idle or
  disconnected player (DB-2) costs the full timer eight times a round.
- **STOPP.** The default "all fields filled" ends the round at the pace of the fastest typist. A
  false claim costs nothing (SEC-3).
- **Typo tolerance** turns distinct correct answers into shared ones (CORE-1).

### 9.3 The daily challenge, quantified (V)

- Validity is `exists (… dictionary_entries where normalized = …)`
  (`20261209130000_bj_daily_per_country.sql:411-412`): exact match, no tolerance.
- Shipped Swedish lists: 46 bundles, 7,359 entries, 92 kB in total. Largest: cities 922,
  animals 593, plants 508, Swedish places 502, first names 476, professions 273, lakes and rivers 160.
- Spot check of the seed files: "Yvonne", "Urban", "Utrecht", "Helgasjön" are absent.
- A letter qualifies for a category with as few as three entries (`minEntries`, line 85).
- Rarity scoring (`bj.daily_points`): a unique answer earns 10 only when at least 21 people have
  played that day; with fewer than five players every answer earns 4. At launch scale the rarity
  mechanic does nothing.
- A reviewer's spot check of about 35 entries found several questionable ones (an English animal
  name, a misspelling, a non-monarch in the monarch list, city districts in the places list) (R).

Conclusion: as shipped, a player who gives a correct Swedish answer will often be told "unknown
word" and receive zero. For a feature whose purpose is daily retention, that is worse than not
having the feature.

---

## 10. Missing Features and Improvement Opportunities

Complexity: XS under a day, S one to two days, M up to a week, L one to three weeks, XL more.

| #   | Proposal                                                                                                    | User problem                                  | Value                                            | Cx  | Depends on                         | Downside                                      | Prio |
| --- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------ | --- | ---------------------------------- | --------------------------------------------- | ---- |
| 1   | Root-domain invite links (custom domain or a `user.github.io` root site) with a real `assetlinks.json`      | Invite links do not open the app              | Fixes the only acquisition funnel                | S   | Final name and package id (BJ-300) | Small yearly cost; one-time re-verification   | P0   |
| 2   | In-game menu: leave, report, rules; confirm on Android back                                                 | Players are trapped in a game                 | Removes rage-quits and orphaned seats            | S   | None                               | None                                          | P0   |
| 3   | "Quick room": one tap with defaults, advanced settings collapsed                                            | Settings overload for hosts                   | Serves the 60-second promise                     | S   | None                               | Fewer hosts discover settings                 | P0   |
| 4   | Visible outcome for every submission: "your answers were not received" with the reason                      | Silent zero-point rounds                      | Trust; turns a mystery into a bug report         | XS  | APP-3                              | None                                          | P0   |
| 5   | Reports independent of "Klar"; advance at 80% done or all connected done; shorter default review            | Lost reports and slow rounds                  | Fair results, better pacing                      | M   | DB-1, DB-2                         | Rule and vector changes in TypeScript and SQL | P0   |
| 6   | Deferred onboarding for invitees: nickname only, then play; age and consent after the first game            | Seven screens before play                     | Invite conversion                                | M   | Legal check on consent order       | Chat must stay off until the age answer       | P1   |
| 7   | Real dictionaries from the existing Wikidata pipeline, plus an in-app "this should count" signal            | Correct answers scoring zero                  | Makes the daily challenge and the badge credible | L   | Licence review (OQ-22)             | Ongoing curation                              | P1   |
| 8   | No typo-merge when both answers are known words; merge only real typos                                      | Different correct answers scored as shared    | Fairness in the default categories               | S   | #7                                 | Needs dictionary coverage                     | P1   |
| 9   | Quorum-based validity (share of votes cast, minimum quorum) and one verdict per duplicate group             | Veto in small rooms, apathy in large ones     | Review that works from 2 to 50                   | M   | #5                                 | Rule change; needs playtesting                | P1   |
| 10  | Pro repositioned around custom categories, saved sets and cosmetic themes; optional "support Kubi" purchase | Weak 50-player hook                           | A reason for ordinary hosts to pay               | S   | Price decision (BJ-301)            | Lower headline feature                        | P1   |
| 11  | Image share card                                                                                            | Text shares do not travel                     | Cheapest organic reach                           | M   | Reverses OQ-53; new dependency     | Bundle size                                   | P2   |
| 12  | One computer opponent or pass-and-play                                                                      | Nothing to do alone                           | Softens cold start                               | L   | #7                                 | Significant new surface                       | P2   |
| 13  | Account linking (already BJ-137)                                                                            | Reinstall loses stats, streaks and categories | Durable identity; simpler Pro restore            | M   | Google sign-in setup               | Collects an e-mail; privacy documents change  | P2   |
| 14  | "Same group again": re-invite the last room's players                                                       | No group memory                               | Retention without a friends graph                | M   | Privacy review                     | Needs a push token or shared link             | P3   |
| 15  | Family defaults: calmer timer, pause for the host, dyslexia-friendly text option                            | Family persona is underserved                 | Accessibility and a stated persona               | S   | None                               | More settings                                 | P3   |

---

## 11. Scope and Roadmap Recommendations

### 11.1 What a first Swedish Android release actually needs

- The room loop: create, join, play, review, results, rematch.
- Quick phrases and reactions; report and block.
- Solo practice.
- Pro with restore, custom categories and saved sets.
- Settings, export and delete.
- Working invite links.

### 11.2 Freeze or hide behind flags for launch

The code can stay. It should not be visible, sold or supported on day one.

| Hide                                                | Why                                                               |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| Romanian: language screen, country switch, ro rooms | Second market before the first has a user; leaks into Swedish UX. |
| Daily challenge, leaderboard, streak                | Dictionaries cannot score it fairly (§9.3).                       |
| Paid packs and "all packs"                          | No demand signal; thin dictionary support.                        |
| Extended statistics                                 | Weak value; unbounded table.                                      |
| Free-text chat                                      | Moderation duty.                                                  |
| Friends leaderboard                                 | Depends on the daily challenge.                                   |
| Web play link on the join page                      | Untested, no CSP, outside the privacy policy.                     |
| School packs                                        | No class mode; conflicts with the 13+ positioning.                |

### 11.3 Missing prerequisites that only the owner can do

- **Irreversible decisions first:** final name and trademark search (BJ-300), then the Android
  package id (OQ-21), then the domain (OQ-7, OQ-55).
- **Legal identity:** a postal address or company for paid apps (OQ-68).
- **Accounts and keys:** GitHub secrets (BJ-124), Sentry and PostHog keys (OQ-5), RevenueCat
  products and prices (BJ-301), Play Console set-up including the data-safety form and content
  rating (BJ-334).
- **Human checks:** Swedish copy review (BJ-330), the device QA checklist (all rows blank), 12
  closed testers for 14 days if the rule applies (BJ-303, OQ-16), auth rate limits and CAPTCHA
  (OQ-72).

### 11.4 Scope-creep risk

The risk is not hypothetical; it already happened. A simple rule would have prevented it: no
story from a later phase starts while an exit criterion of the current phase is open. The backlog
currently also holds a subscription epic (BJ-340 to BJ-344). I recommend parking it until there
is retention data.

### 11.5 Priorities

| Tier | Content                                                                                                                            | Reasoning                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| P0   | Fix the game loop (APP-1, 2, 3, 5, DB-1); first real device playtest; working invite links; backups; decisions on name, id, domain | Without these there is no product to test, and some choices cannot be undone later. |
| P1   | Review redesign, quick room, in-game menu, deferred onboarding, Pro repositioning, abuse fixes (SEC-1 to SEC-4), closed test       | Makes the first sessions good and the launch safe.                                  |
| P2   | Real dictionaries, then the daily challenge; image share; account linking; a bot                                                   | Retention and reach, once the core is proven.                                       |
| P3   | Romania as its own launch; packs; iOS; subscription; public rooms; school mode                                                     | Each needs evidence from the Swedish launch first.                                  |

---

## 12. UX/UI Assessment

Judged from screen code, copy files and wireframes. No build was run, so visual polish, keyboard
behaviour, TalkBack and font scaling on a device are **N**.

| Area                    | Finding                                                                                                                                                                       | Suggested change                                                                 | Label |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----- |
| Onboarding              | Language, up to three intro cards, nickname, age, consent. A Swedish user meets a language choice and a mention of Romania before anything else.                              | Default the language from the device; show the language choice only in Settings. | R     |
| Navigation              | No way to leave during answering, review or results. `leave_room` is called only from the lobby and game over. Android back in the lobby leaves without telling the server.   | In-game menu; back-button confirmation.                                          | R     |
| Create room             | About 13 controls on one flat screen; rules, safety and scoring interleaved; "Ensam kvar ger 15 p" unexplained.                                                               | Quick start; group as "Rules", "Review", "Social"; one line of help per toggle.  | R     |
| Terminology             | "Rapportera" means both "this answer does not count" and "report abuse".                                                                                                      | Use "Räknas inte" for answers; keep "Rapportera" for people.                     | R     |
| Feedback and errors     | Full-screen error states, an offline banner with a solo fallback and inline field errors are good. Missing exactly where it matters: lost answers, lost reports, closed room. | See APP-3, APP-5, APP-8.                                                         | V/R   |
| Answering with keyboard | Header and footer are pinned around a padded keyboard-avoiding view; with 8 to 15 inputs on a 5-inch phone only two or three fields may be visible.                           | Device test; collapse the header while typing.                                   | H     |
| Review at scale         | Full cards with 48 dp buttons per answer; unreadable for 50 answers in 20 s.                                                                                                  | Compact rows above 10 answers; show only disputed answers by default.            | R     |
| Daily results           | "Okänt ord" with no caveat or appeal, while solo practice admits the list is incomplete.                                                                                      | Same caveat; a "should count" button.                                            | R     |
| Accessibility           | Labels throughout, icon plus text for state, reduced-motion toggle, font-scale cap of 2. Risk: four-option segmented controls at 200%.                                        | TalkBack and 200% pass on a device (release checklist row 7 is unticked).        | R     |
| Copy                    | Swedish reads naturally; minor nits ("Gå med med kod", "set" versus "listor"). Romanian is complete; "cameră" is used for both room and camera.                               | Native review for both (BJ-330 is open).                                         | R     |
| Brand consistency       | The app says Kubi; invite URLs, the scheme and the README say Bokstavsjakt. The web invite page is Swedish and English only, even for Romanian rooms.                         | Resolve with the domain decision.                                                | V     |
| Visual consistency      | Tokens and components are centralised; a dark theme is specified.                                                                                                             | Not assessable without a build.                                                  | N     |

---

## 13. Security Audit and Threat Model

Scope: Postgres schema, RLS and RPCs; Realtime authorization; the RevenueCat webhook; client-side
handling of keys, consent and input; CI and dependency supply chain. Reference: OWASP ASVS and the
OWASP API Security Top 10, applied to what exists here. XSS, CSRF, SSRF and file upload are not
applicable in the usual sense: there is no server-rendered HTML with user content, no cookie
session, no server-side fetch of user-supplied URLs and no upload.

**Result: no CRITICAL or HIGH vulnerability.** Six MEDIUM, the rest LOW or informational.

### 13.1 Threat model

**Critical assets**

| Asset                                   | Why it matters                                          |
| --------------------------------------- | ------------------------------------------------------- |
| Service-role key and webhook secret     | Full database access; ability to grant entitlements     |
| Entitlements table                      | The only paid value                                     |
| Game integrity (answers, scores)        | The product itself                                      |
| Free-tier quotas (DB size, MAU, egress) | Availability: exhaustion stops the service for everyone |
| Moderation state (mutes, bans, reports) | Store-policy compliance; can be weaponised              |
| Personal data                           | Nickname, avatar, age flag, stats, purchases; GDPR      |
| Android upload keystore                 | App identity on Google Play                             |

**Attackers and likelihood**

| Attacker                            | Capability                                              | Likelihood | Main target                       |
| ----------------------------------- | ------------------------------------------------------- | ---------- | --------------------------------- |
| Bored player with a modified client | Calls any RPC with crafted payloads                     | High       | Scores, STOPP, review             |
| Griefer with throwaway accounts     | Unlimited anonymous sign-ups (subject to per-IP limits) | Medium     | Auto-mute, leaderboard, reports   |
| Script abuser                       | Sustained request volume                                | Medium     | Free-tier CPU, storage and quotas |
| Kicked or banned user               | Existing socket, new anonymous account                  | Medium     | Continued access                  |
| Supply-chain attacker               | Compromised action or download in CI                    | Low        | Keystore, service-role key        |
| Data thief                          | Direct table reads, IDOR attempts                       | Low        | Other users' data                 |

**Trust boundaries**

1. Client to PostgREST: the JWT is the only trusted input. Well enforced.
2. PostgREST pre-request hook to RPC: same transaction, which is the root of SEC-1.
3. Server to clients over Realtime: server-sent only. Authorization is evaluated at channel join.
4. RevenueCat to the Edge Function: shared secret.
5. GitHub Actions to Supabase: service-role key in repository secrets.
6. Tests to production: the SQL harness uses shims for `auth`, `realtime` and `cron`; several
   guarantees are proven against the shims only.

**Existing mitigations (R):** caller identity from `auth.uid()` on every RPC; strict payload keys;
`search_path = ''` on every function; RLS on every table with no client write grants; column
grants that hide password hashes and raw answer text; bcrypt room passwords; server-only
broadcast; constant-time webhook secret check with event-id idempotency; consent-gated telemetry;
a client guard that refuses to start with a secret key.

### 13.2 Medium-severity findings

#### SEC-1 · MEDIUM · Request budget is bypassable

| Field          | Detail                                                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component      | `supabase/migrations/20261209150000_bj_request_budget.sql:99-104`                                                                                                                                                                                       |
| Description    | The per-user budget skips read-only transactions and counts inside the request's own transaction.                                                                                                                                                       |
| Evidence       | V: `if v_uid is null or current_setting('transaction_read_only') = 'on' … then return;`. R: the counter insert shares the request transaction, so a request that ends in a raised error rolls its own count back.                                       |
| Impact         | Read RPCs called by GET (leaderboard, review, snapshot, export) are never counted; failing requests still do their work (settings validation, bcrypt) uncounted. Unmetered CPU on the free tier. The existing security review marks this risk as fixed. |
| Exploitability | Any anonymous account with a script. Depends on PostgREST running GET RPCs read-only on the live project (N).                                                                                                                                           |
| Remediation    | Refuse GET on `/rpc/*` in the hook; count in a way that survives rollback or add a coarse gateway limit; cap the leaderboard query cost.                                                                                                                |
| Verification   | On a test project, loop `GET /rpc/get_daily_leaderboard` 500 times and expect `rate_limited`; loop a failing RPC and check that `request_counts` grows.                                                                                                 |

#### SEC-2 · MEDIUM · Three throwaway accounts can chat-mute any player for 24 hours

| Field          | Detail                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component      | `20261205110000_bj_reports.sql:29-46`, `20261205120000_bj_auto_mute.sql`                                                                                                        |
| Description    | `report_player` accepts any existing user as target. The room id is stored unchecked and the "snapshot" is reporter-typed text.                                                 |
| Evidence       | V: the only target check is `v_target = v_uid or not exists (select 1 from public.profiles where id = v_target)`. R: the trigger mutes at three distinct reporters in 24 hours. |
| Impact         | Targeted loss of chat, repeatable daily; fabricated evidence in the moderation queue. Target ids are available from room snapshots and the top-100 leaderboard.                 |
| Exploitability | Anyone able to create three anonymous accounts.                                                                                                                                 |
| Remediation    | Require reporter and target to have shared a room recently; verify the room id; weight reporters by account age or games played; drop user ids from leaderboard rows.           |
| Verification   | Three fresh users who never shared a room report X; expect rejection and no mute.                                                                                               |

#### SEC-3 · MEDIUM · STOPP trusts the client's filled count

| Field          | Detail                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Component      | `20261203210000_bj_press_stop.sql:48-54`                                                                                                         |
| Description    | The server checks the stop rule against a number the client supplies; the later comparison is "recorded only, no penalty" (OQ-42).               |
| Evidence       | V: `if not bj.can_press_stop(v_room.settings ->> 'stopRule', v_filled, v_total)` where `v_filled` comes from the payload.                        |
| Impact         | A modified client ends every round the instant it starts; everyone else gets three seconds. Contradicts NFR-SEC-2 ("server-authoritative game"). |
| Exploitability | Any participant, trivially.                                                                                                                      |
| Remediation    | Carry the answers in `press_stop` (atomic submit and stop), or require a stored submission and check its real filled count.                      |
| Verification   | Call `press_stop` with a full claim and no submission; expect `stop_not_allowed`.                                                                |

#### SEC-4 · MEDIUM · Storage and quota exhaustion through free anonymous accounts

| Field          | Detail                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component      | Retention job, `answer_frequency`, `request_counts`, `cron.job_run_details`                                                                                                     |
| Description    | No purge of stale anonymous users; `answer_frequency` keeps every distinct valid free-text answer forever; minute counters are kept two days; cron run history is never pruned. |
| Evidence       | V: no statement in any migration deletes from `cron.job_run_details`. R: the other three.                                                                                       |
| Impact         | The 500 MB and 50,000-MAU limits fill; the project restricts writes for everyone.                                                                                               |
| Exploitability | A bot pair playing long games with unique strings, or mass sign-ups. Reachability depends on Auth per-IP limits and CAPTCHA (N, OQ-72).                                         |
| Remediation    | Purge anonymous users inactive for N days; cap or drop `answer_frequency`; prune minute buckets after minutes, cron history after days; enable CAPTCHA.                         |
| Verification   | Retention test asserting an inactive anonymous user and old cron rows are deleted.                                                                                              |

#### APP-6 · MEDIUM (privacy) · A consent withdrawal can be reverted

| Field          | Detail                                                                                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component      | `app/src/stores/settingsSync.ts:73-95`                                                                                                                               |
| Description    | On every session start the server copy of settings is applied over the local copy whenever it is non-empty; uploads are debounced 800 ms and failures are swallowed. |
| Evidence       | V: `onReady` applies `fromServer` unconditionally; `push(...).catch(() => undefined)`. R: consequences for the analytics id and crash reporting.                     |
| Impact         | A user who turns analytics off while offline, or closes the app within 800 ms, gets `analyticsConsent: true` back on next launch. A GDPR consent-withdrawal defect.  |
| Exploitability | Not an attack; a correctness failure triggered by ordinary use.                                                                                                      |
| Remediation    | A persisted "dirty" flag so local changes win; never raise consent from server data.                                                                                 |
| Verification   | Unit test: toggle consent off with the push failing, restart the sync, expect consent to stay off.                                                                   |

#### OPS-2 · MEDIUM (deployment integrity) · Unverified commits deploy to the production web client

| Field          | Detail                                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component      | `.github/workflows/pages.yml`                                                                                                                                                          |
| Description    | Every push touching `app/**` or `packages/**` builds the web game against the production backend and publishes it. The job runs only `check-web.mjs` first and does not wait for CI.   |
| Evidence       | V: trigger paths, absence of `needs`, default backend URL and publishable key in the workflow (both public by design).                                                                 |
| Impact         | A broken or malicious commit reaches real users of the web client within minutes. The `/play/` path is exempt from the CSP check and is not covered by the privacy policy (OPS-17, R). |
| Exploitability | Requires push access; the realistic risk is an agent mistake, not an outsider.                                                                                                         |
| Remediation    | Trigger Pages from a successful CI run; add a CSP to the web build; cover the web client in the privacy policy.                                                                        |
| Verification   | Push a commit that fails `verify`; confirm no deployment happens.                                                                                                                      |

### 13.3 Low-severity and informational findings

| ID     | Sev  | Description                                                                                                                                                    | Component                                              | Impact                                                                                  | Remediation                                                                                | Verification                                                           | Label |
| ------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ----- |
| SEC-5  | LOW  | `submit_daily` returns live rarity; one attempt per account; dictionaries are public in the repo. Throwaway accounts can probe, then the main account submits. | `bj_daily_per_country.sql:228-233, 393-404`            | Leaderboard farming; chosen nicknames in the national top 100.                          | Hide rarity until the day is final; require account age or a played game to be ranked.     | Probe with two accounts; expect no rarity before finalisation.         | R     |
| SEC-6  | LOW  | The webhook accepts sandbox purchases by default and reads the body before checking the secret.                                                                | `functions/_shared/revenuecat.ts:57,127`               | Tester purchases grant real Pro in production.                                          | Default to reject; check auth first; add the setting to the release checklist.             | Send a sandbox event without the flag; expect no entitlement.          | R     |
| SEC-7  | LOW  | Realtime authorization is evaluated at channel join; a kicked player may keep receiving until the socket closes. Broadcasts persist about three days.          | `bj_snapshot_broadcast.sql:19-21`                      | Kicked players keep reading chat and results; "chat never stored" is not strictly true. | Rotate the topic after a kick; correct the privacy statement.                              | Kick a connected client; assert it receives nothing further.           | H     |
| SEC-8  | LOW  | Grace is hard-coded to 3 s in the state guard but configurable in two other places.                                                                            | `bj_game_loop.sql:37` vs `:299-300`                    | Raising the setting would expose answers while submissions are still accepted. Latent.  | Use the stored `grace_until` in the guard.                                                 | Set grace to 6 s; assert review is hidden at +4 s.                     | R     |
| SEC-9  | LOW  | Eight tables are select-granted although the app is RPC-only; "permission denied" for others relies on default privileges of the creating role.                | `bj_schema.sql:637-672`                                | Unmetered scans; a guarantee proven on the shim only.                                   | Revoke the unused grants; add explicit revokes to the lockdown function.                   | Query `role_table_grants` on the live project.                         | R     |
| SEC-10 | LOW  | Password failures are limited per user per room; a new anonymous user resets the limit. bcrypt cost is the default 6.                                          | `bj_join_room.sql:87-95`, `bj_create_room.sql:512`     | 4-character room passwords are guessable at volume.                                     | Per-room failure cap; cost 10.                                                             | Fail five times from each of three users; expect a room-level lockout. | R     |
| SEC-11 | LOW  | Ban checks run only in create and join; `delete_my_data` erases reports about the user, the ban and the audit rows; audit log has no actor column.             | `bj_schema.sql:501-510`, `bj_admin.sql:15`             | Bans are trivially evaded and leave no trace.                                           | Keep a minimal tombstone for sanctioned accounts (document the legal basis); add an actor. | Ban, delete, re-create; check the audit trail.                         | R     |
| CORE-2 | LOW  | Invisible characters in answers defeat duplicate detection.                                                                                                    | `game-core/src/answer.ts:16`, SQL `bj.sanitize_answer` | Colluding or solo players turn shared answers into unique ones.                         | Strip format and control characters in both implementations; add vectors.                  | Vector: "Oslo" vs "Os + U+200B + lo" must match.                       | R     |
| APP-13 | LOW  | The daily 90 s limit is enforced on the client only.                                                                                                           | `app/src/stores/dailyDraft.ts:54`                      | Leaderboard is gameable with unlimited time.                                            | Record a server start time in `get_daily`; reject late submissions.                        | Submit after 10 minutes; expect rejection.                             | R     |
| OPS-7  | LOW  | Actions pinned by mutable tag, including a third-party emulator action; `curl \| bash` install; an unverified jar executed after the keystore is on disk.      | `e2e.yml`, `android-release.yml`                       | Supply-chain path to the signing key.                                                   | Pin by commit SHA; verify checksums; delete the keystore before later steps.               | Review the workflow files.                                             | R     |
| OPS-8  | LOW  | The dependency audit gate passes when `npm audit` produces no output (for example, a network failure).                                                         | `scripts/audit-gate.mjs:22-28`                         | A broken audit looks like a clean one.                                                  | Fail when the report is missing or lacks metadata.                                         | Run with the registry unreachable; expect failure.                     | V     |
| OPS-10 | LOW  | Secret scanner lacks database-password, keystore-password and connection-string patterns; an inline allow comment disables it; the hook is opt-in.             | `scripts/check-secrets.mjs`                            | A leak can pass the scan.                                                               | Add the patterns; require a reason on allows; enable GitHub push protection.               | Unit tests with sample strings.                                        | R     |
| H4     | LOW  | `allowBackup` is not set; AsyncStorage including the refresh token may be restored to another device by Android auto-backup.                                   | `app/app.json`                                         | Two devices sharing one rotating token.                                                 | Set `allowBackup` false or exclude the storage file.                                       | `adb bmgr` backup and restore.                                         | H     |
| SEC-12 | INFO | `hostIsPro` is sent regardless of the badge opt-out; one user can consume the room's chat cap; the minimum-version header is optional.                         | Various                                                | Minor.                                                                                  | Tidy when touching those functions.                                                        | n/a                                                                    | R     |

### 13.4 Data protection and privacy

| Topic               | Assessment                                                                                                                                                                             | Label |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Data minimisation   | Good: anonymous id, nickname, avatar, age flag, settings, stats, purchases, moderation records. No e-mail, phone, location or advertising id.                                          | R     |
| Encryption          | In transit by the platform. At rest by the platform. Room passwords hashed.                                                                                                            | R/N   |
| Secrets             | None found in the working tree by the scanner (V) or by a manual grep (R). Only the project URL and publishable key appear, which are public by design.                                | V/R   |
| Retention           | Game data 24 h, daily answers 7 days, reports 90 days are scheduled. Gaps: stale anonymous accounts, `answer_frequency`, `daily_stats`, cron history, broadcast storage.               | R     |
| Export and deletion | Both RPCs exist with tests. Whether deletion really removes the `auth.users` row on the live project is N.                                                                             | R/N   |
| Consent             | Off by default and gated; defect APP-6 can turn it back on.                                                                                                                            | V     |
| Web client          | Deployed to production but not mentioned in the privacy policy; browser storage is not described.                                                                                      | R     |
| Age                 | Under-13 path in the app versus "not for under 13" in the listing; school content. Needs a decision and a legal check before submission (GDPR Article 8, Google Play Families policy). | R     |
| Controller identity | Name and town published, address on request (OQ-68). Sufficient for the policy page is a legal question; Google Play's trader declaration will require an address for paid apps.       | R     |
| Processors          | Supabase, RevenueCat, PostHog, Sentry, Google listed. Whether data-processing agreements are signed is N.                                                                              | N     |
| Backups             | None. See OPS-4.                                                                                                                                                                       | R     |

### 13.5 Claims in the existing `docs/SECURITY-REVIEW.md`

- **Confirmed by the security reviewer:** identity from the JWT, strict keys, pinned search path,
  RLS everywhere, hidden columns, answer secrecy, service-only entitlement RPC, webhook secret
  handling, server-only broadcast.
- **Overstated or stale:** S3 "Fixed" (bypassable, SEC-1); "last reviewed" predates nine
  migrations including the fix itself; the NFR-SEC-2 row omits the unverified STOPP claim; S4
  "Low" ignores storage exhaustion; "chat stores nothing" is true for application tables only.

### 13.6 Live-project checklist (cannot be proven from the repository)

1. The pre-request hook is configured on the `authenticator` role and counter rows appear.
2. GET RPC calls and erroring calls: are they counted?
3. Exposed API schemas are `public` only; GraphQL is disabled if unused.
4. Table and function grants for `anon` and `authenticated` match the tests.
5. Realtime: public access off; a kicked client stops receiving; `realtime.send` really delivers.
6. `cron.job` lists five active jobs with successful runs.
7. Auth: anonymous sign-in rate per IP, CAPTCHA, token lifetime.
8. Function secrets set; sandbox purchases rejected in production; a test event reaches the
   database.
9. `delete_my_data` removes the auth user.
10. Postgres logging does not capture RPC parameters (room passwords, chat).
11. The Supabase security advisor is clean.
12. GitHub: repository visibility, secret scanning and push protection, Pages environment
    protection.

---

## 14. Testing and Quality Assurance

### 14.1 What exists

| Level               | State                                                                                                                                             | Label |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Unit (rules)        | 603 tests, shared JSON vectors, property checks for validity thresholds. Strong.                                                                  | V     |
| Contract (protocol) | 439 tests; RPC and event lists tied to `docs/API.md`. The version gate is blind to refinements (CORE-9).                                          | V/R   |
| Content             | 1,380 tests including a 1,000-case dictionary parity set.                                                                                         | V     |
| App unit/component  | 979 tests, 95% threshold with no exclusions. Fakes sit at the Supabase client boundary, which is the right seam, and fake timers drive deadlines. | V/R   |
| SQL                 | 55 files, about 11,000 lines against real Postgres with a deterministic clock. Not run in this audit.                                             | R     |
| Load                | A 50-client SQL simulation for message counts. Skips `get_review`; uses short words.                                                              | R     |
| End-to-end          | Maestro flows exist. **They have never run**: the nightly job exits early without a test backend, and no free project slot exists for one.        | R     |
| Device QA           | A checklist exists; every row is blank.                                                                                                           | R     |
| Security tests      | RLS and privilege tests enumerate tables from the catalogue. Proven against shims.                                                                | R     |
| Performance tests   | None on a device or real backend.                                                                                                                 | V     |
| CI                  | Runs `verify` and the audit gate on push to `main` only. No pull-request trigger, `cancel-in-progress: true`.                                     | V     |

### 14.2 Why high coverage did not find the worst defect

Coverage counts lines executed inside one package. APP-1 is a line that does not exist, on a
boundary that no test crosses. The same is true of APP-2 (no test backgrounds the app), DB-2 (no
test has a player disconnect during review) and DB-3 (the frozen test clock cannot produce lock
waits). Some tests actively protect defects: the dropped-report behaviour, the silent `too_late`
status and the article vector are all asserted.

Filler also exists (R): tests that every export is defined, that a constant equals itself, that a
JavaScript string is not mutated. They cost little, but they inflate the numbers the project uses
to judge itself.

### 14.3 Prioritised testing strategy

| Prio | Test                                                                                                                                                                    | Catches               |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| P0   | **Client-against-harness integration test**: run the real app stores and connection code against the SQL harness for one full game, with the clock advanced past 300 s. | APP-1, contract drift |
| P0   | One manual game longer than five minutes on two real devices, before anything else.                                                                                     | APP-1, APP-5, pacing  |
| P0   | App goes to background two seconds before the deadline; answers must arrive.                                                                                            | APP-2                 |
| P0   | Reports toggled, timer expires without "Klar"; reports must count.                                                                                                      | DB-1                  |
| P0   | Room closed by the host while guests are in a round; guests see "room closed".                                                                                          | APP-5                 |
| P1   | A participant disconnects during review; thresholds and early advance use connected players.                                                                            | DB-2                  |
| P1   | Sweep running against concurrent `submit_reviews` and `start_game` on two connections with explicit interleaving.                                                       | DB-3, DB-4            |
| P1   | `get_review` and `finish_round` with 50 players and long distinct answers; assert a time bound.                                                                         | DB-9                  |
| P1   | Any RPC executed with the pre-request hook in the same transaction, including a failing one.                                                                            | SEC-1                 |
| P1   | Run the Maestro flow. GitHub runners have Docker, so a local Supabase stack can serve it at no cost without a second project.                                           | The whole stack       |
| P2   | New vectors: Island/Irland, zero-width characters, "The Who" for T, a 16-emoji nickname with "#2", repeated letter after pool exhaustion.                               | CORE-1, 2, 3, 5, 12   |
| P2   | Consent turned off while the upload fails, then restart.                                                                                                                | APP-6                 |
| P2   | Two rooms reaching game over at the same instant.                                                                                                                       | DB-5                  |
| P2   | Three never-met accounts report one user.                                                                                                                               | SEC-2                 |

### 14.4 CI recommendations

- Remove `cancel-in-progress` on `main` so every pushed commit gets a verdict.
- Make the Pages deployment depend on a green CI run.
- Add a pre-push hook that runs the gate, since no pull request does.
- Treat the release smoke test described in ADR-0006 as a real workflow, or delete the references.

---

## 15. Infrastructure and Operational Cost Assessment

### 15.1 Services

| Service        | Wired today?                   | Free limit relied on                                       | When exceeded           | Lock-in                                  |
| -------------- | ------------------------------ | ---------------------------------------------------------- | ----------------------- | ---------------------------------------- |
| Supabase       | Yes, live project              | 500 MB, 200 connections, 2 M messages, 50k MAU, 2 projects | Restriction, not a bill | High: RPC, RLS, Realtime, anonymous auth |
| GitHub Actions | Yes                            | 2,000 minutes a month if the repository is private         | CI stops                | Low                                      |
| GitHub Pages   | Yes, live                      | Free for public repositories                               | n/a                     | Low, but URLs are baked into the app     |
| RevenueCat     | Code only, no keys             | Free under a monthly revenue threshold                     | Revenue share           | Medium                                   |
| PostHog (EU)   | No-op, no key                  | About 1 M events a month                                   | Events dropped          | Low                                      |
| Sentry         | No-op, no key                  | About 5k errors a month                                    | Events dropped          | Low                                      |
| Google Play    | Not started                    | n/a                                                        | 15% of revenue          | High: package id is permanent            |
| SonarCloud     | Config file present            | Free for public repositories                               | Paid                    | None. Not listed in `docs/COSTS.md` (R). |
| Mail domain    | In use for the support address | n/a                                                        | Paid                    | Low. Not listed in `docs/COSTS.md` (R).  |

Every "Verified on" cell in `docs/COSTS.md` is empty (V). Whether the repository is public or
private is N; it changes both the Actions and the Pages cost picture.

### 15.2 Operational findings

| ID     | Sev    | Finding                                                                                                                                                                                                                    | Label |
| ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| OPS-4  | HIGH   | No backups. The restore runbook offers only an optional manual dump. A project loss destroys profiles, stats, streaks, saved sets, bans and entitlements. Pro is recoverable only if the user taps restore; stats are not. | R     |
| OPS-3  | HIGH   | No migration deployment automation and no record of what is applied to the live project. Rollback is forward-only. Edge Function deployment is manual.                                                                     | V/R   |
| OPS-5  | HIGH   | The usage alert, the weekly health summary and the keep-alive are no-ops until repository secrets are set; the E2E job skips. The keep-alive that should prevent the free-plan pause therefore does not run.               | R     |
| OPS-1  | HIGH   | Nothing gates `main`. CI runs after the push, and superseded runs are cancelled, so intermediate commits get no verdict.                                                                                                   | V     |
| OPS-6  | MEDIUM | No crash or analytics telemetry is enabled anywhere. The first sign of a production problem would be a store review.                                                                                                       | R     |
| OPS-9  | MEDIUM | The Android workflow builds a bundle but is not a release pipeline: `versionCode` is static at 1 (V), missing variables yield a build with no backend and no failure, upload and tagging are manual, no Gradle cache.      | V/R   |
| OPS-12 | MEDIUM | The capacity model is optimistic (chat during review not budgeted; counting rule assumed; latency unmeasured).                                                                                                             | R     |
| OPS-18 | MEDIUM | Store blockers in the repository: placeholder certificate fingerprint (V), a live Play link to an unpublished package, a placeholder URL in the listing, no web account-deletion URL.                                      | V/R   |
| OPS-20 | LOW    | The minimum target SDK constant in the Android check may be stale for the submission date. Verify against the current Play requirement.                                                                                    | N     |

### 15.3 Challenging the $0 goal

The goal is achievable only at hobby scale, and it is not free of trade-offs.

**What $0 costs you**

- No backups or point-in-time recovery.
- No staging environment, and no second project for end-to-end tests.
- A project that pauses after about a week without activity.
- A hard ceiling of roughly 1,000 monthly active players or 20 concurrent ten-player rooms.
- If the repository is private: 2,000 CI minutes a month. A nightly Android build without cache
  (20 to 30 minutes) uses 600 to 900 of them alone; at the pace of the last nine days the quota
  would last less than a week (R, estimate).

**Costs that are effectively not optional**

- A domain, about 150 kr a year, or a root user site, for working invite links.
- A postal address service or a company for the trader declaration on paid apps.

**Unit economics (assumptions: 25% VAT, 15% store fee, about 10.6 SEK per USD)**

| Item                                | Value                                       |
| ----------------------------------- | ------------------------------------------- |
| Pro price                           | 49 kr                                       |
| After VAT                           | 39.20 kr                                    |
| After store fee                     | about 33 kr                                 |
| Supabase Pro                        | $25, about 265 kr a month                   |
| Pro sales needed to cover it        | about 8 every month, indefinitely           |
| At 1 to 2% conversion               | roughly 400 to 800 new installs every month |
| One 50-player game on the free plan | about 1.5% of the monthly message quota     |

A one-time purchase funding a recurring cost means acquisition can never stop. The upgrade
trigger in the cost plan ("when revenue covers it") is the right rule; the point is that the
first paid month arrives exactly when the game starts to succeed.

**Recommendation.** Keep the $0 target for infrastructure, but spend on the two things that
protect the launch: a domain, and an off-site encrypted nightly `pg_dump` (a scheduled GitHub
Action writing to free object storage is enough). Decide in advance that reaching 70% of any
Supabase limit means upgrading rather than degrading.

### 15.4 Content and licences

- Fonts are OFL; avatars (28) and sounds (5) are original; the category library has 170 Swedish
  categories against a requirement of 120 (R).
- All 46 Swedish dictionary bundles are described as "curated seed lists" authored in the
  repository (V). They were written by an AI from general knowledge. The CC0 claim on factual
  word lists carries low legal risk; the accuracy risk is real (§9.3).
- The Wikidata step of the pipeline exists but has not been run for Swedish (R).

---

## 16. Critical Findings and Risks

### 16.1 Release blockers

| #   | ID           | Finding                                                                                    | Label |
| --- | ------------ | ------------------------------------------------------------------------------------------ | ----- |
| 1   | APP-1        | No heartbeat: rooms close after five minutes.                                              | V     |
| 2   | APP-2, APP-3 | Answers lost when the app is backgrounded at the deadline, with no message.                | V/R   |
| 3   | DB-1, APP-8  | Unconfirmed reports dropped at the review timer.                                           | V     |
| 4   | APP-5        | Closed room shows an endless loading screen.                                               | V     |
| 5   | OPS-14       | Daily challenge scores correct answers as zero.                                            | V     |
| 6   | OPS-4        | No backups; a project loss is unrecoverable and bricks installs.                           | R     |
| 7   | OPS-3        | No migration deployment path or record of live state.                                      | V/R   |
| 8   | PROD-1       | No evidence of a completed game on a real device; E2E, latency and device tests never ran. | V/R   |
| 9   | PROD-2       | Invite links cannot open the app; certificate fingerprint is a placeholder.                | V     |
| 10  | PROD-3       | Name, trademark, package id, domain, legal address, prices and store set-up are all open.  | V     |
| 11  | OPS-16       | Age positioning contradicts itself across the app, the listing and the content.            | R     |

Update 2026-12-10: blocker 1 has a fix that is not yet proven on devices, and blocker 2 is partly
fixed (APP-2 in part, APP-3 not at all). Both stay on this list until a real game confirms them.
See "Remediation status" at the top.

### 16.2 Risk register

| Risk                                                                           | Likelihood | Impact | Mitigation                                                           |
| ------------------------------------------------------------------------------ | ---------- | ------ | -------------------------------------------------------------------- |
| First real playtest reveals more defects of the APP-1 kind                     | High       | High   | Playtest now, before any further feature work.                       |
| Package id or name chosen in haste and regretted                               | Medium     | High   | Do the trademark search first; these cannot be changed after upload. |
| Additive server change breaks installed apps (ARCH-1)                          | High       | High   | Tolerant response parsing before the first store release.            |
| Low willingness to pay for the 50-player hook                                  | High       | Medium | Reposition Pro; measure "limit hit" events.                          |
| Solo owner overloaded by moderation, support and two markets                   | High       | Medium | Launch with one market, free-text chat off.                          |
| Abuse by throwaway accounts (mute bombing, storage exhaustion)                 | Medium     | Medium | SEC-2, SEC-4, CAPTCHA.                                               |
| Free-plan pause or limit during a growth moment                                | Medium     | High   | Working keep-alive; pre-agreed upgrade trigger.                      |
| Store rejection over age positioning, data-safety form or missing deletion URL | Medium     | High   | Resolve OPS-16 and OPS-18 before submission.                         |
| Agents continue to add scope faster than anything is validated                 | High       | High   | Feature freeze; phase gate rule (§11.4).                             |
| Windows-only owner cannot run the binding gate                                 | Certain    | Medium | MAINT-1.                                                             |

---

## 17. Prioritized Improvement Backlog

Complexity: XS, S, M, L, XL as in §10. Each row is listed once.

### A. Critical bugs and technical corrections

| ID  | Recommendation                                                                   | Prio | Benefit                                | Cx  | Depends on | Risk of doing it                      | Reasoning                              |
| --- | -------------------------------------------------------------------------------- | ---- | -------------------------------------- | --- | ---------- | ------------------------------------- | -------------------------------------- |
| A1  | Send `heartbeat` every 10 s from the room connection; resync on a version gap    | P0   | Games longer than five minutes work    | S   | None       | Request-budget interaction; test it   | APP-1                                  |
| A2  | Flush answers on background and on route removal; arm the timer during answering | P0   | No lost rounds                         | M   | A6         | Early flush must not be final         | APP-2                                  |
| A3  | Show failed or late submissions to the player                                    | P0   | Trust; diagnosable reports             | XS  | None       | None                                  | APP-3                                  |
| A4  | Send reports independently of "Klar", or accept them briefly after the timer     | P0   | Wrong answers can actually be rejected | M   | None       | Rule change in SQL and tests          | DB-1, APP-8                            |
| A5  | Render `CLOSED` as "room closed"                                                 | P0   | No dead-end spinner                    | XS  | None       | None                                  | APP-5                                  |
| A6  | Server accepts answer upserts until grace; add one second of server-side slack   | P0   | Robust to latency                      | S   | None       | Vectors for the grace boundary change | APP-4, OQ-60                           |
| A7  | Count only connected players as eligible reviewers                               | P1   | Review works when someone drops        | S   | A1         | Needs heartbeats to be reliable first | DB-2                                   |
| A8  | First-letter rule accepts the article-kept form                                  | P1   | "The Who" is valid for T               | S   | None       | Vector change                         | CORE-3                                 |
| A9  | Bound nicknames by code points including the suffix                              | P1   | No room-breaking nickname              | XS  | None       | Protocol bump                         | CORE-5                                 |
| A10 | Strip format and control characters from answers in TypeScript and SQL           | P1   | Duplicate detection cannot be dodged   | S   | None       | Parity vectors                        | CORE-2                                 |
| A11 | Guard the room store by room id; reset on unmount                                | P1   | No cross-room state bleed              | S   | None       | None                                  | APP-7                                  |
| A12 | Handle auth state changes; recover from a revoked token                          | P1   | No silent dead session                 | S   | None       | None                                  | APP-12                                 |
| A13 | Low-severity SQL corrections as a batch (DB-12 to DB-18, CORE-12)                | P2   | Fewer edge-case failures               | M   | None       | Regression risk; add tests first      | Individually small, collectively noisy |

### B. Architectural improvements

| ID  | Recommendation                                                           | Prio | Benefit                                  | Cx  | Depends on        | Risk                               | Reasoning      |
| --- | ------------------------------------------------------------------------ | ---- | ---------------------------------------- | --- | ----------------- | ---------------------------------- | -------------- |
| B1  | Tolerant parsing of responses and events; ignore unknown event types     | P0   | Server can evolve without forced updates | S   | None              | Slightly weaker client validation  | ARCH-1, CORE-4 |
| B2  | Squash migrations into one baseline before launch                        | P1   | A readable server                        | M   | No live user data | Must match the live schema exactly | ARCH-2         |
| B3  | Sweep as a procedure committing per room, due rooms only, `skip locked`  | P1   | No cross-room stalls or deadlocks        | M   | None              | Behavioural change under load      | DB-3           |
| B4  | Fetch the backend endpoint from a static config with a compiled fallback | P2   | Recoverable from project loss            | S   | Domain decision   | One more request at start          | ARCH-3         |
| B5  | Deltas for chat, reactions and progress instead of full snapshots        | P2   | Lower egress; fewer re-renders           | M   | B1                | Reducer complexity                 | ARCH-5         |
| B6  | One verdict per duplicate group                                          | P2   | Consistent scoring                       | M   | A4                | Rule change; playtest              | CORE-6         |
| B7  | Remove dead schema and the unused `parse.ts` helpers, or use them        | P3   | Less to read                             | S   | B2                | None                               | DB-11, CORE-13 |

### C. Security improvements

| ID  | Recommendation                                                                    | Prio | Benefit                             | Cx  | Depends on     | Risk                                   | Reasoning       |
| --- | --------------------------------------------------------------------------------- | ---- | ----------------------------------- | --- | -------------- | -------------------------------------- | --------------- |
| C1  | STOPP carries or requires the answers; verify the real filled count               | P1   | Removes a one-call grief            | M   | A6             | Client flow change                     | SEC-3           |
| C2  | Reports require a shared room; verify the room id                                 | P1   | Auto-mute cannot be weaponised      | S   | None           | Legitimate late reports need a window  | SEC-2           |
| C3  | Refuse GET on RPCs; count requests so that rollbacks do not erase them            | P1   | The budget actually limits          | M   | Live check     | May need a gateway-level limit         | SEC-1           |
| C4  | Purge stale anonymous users; prune counters and cron history; cap frequency table | P1   | Free tier cannot be filled          | S   | None           | Deleting users with purchases: exclude | SEC-4, DB-8     |
| C5  | Local consent always wins over the server copy                                    | P1   | GDPR-correct withdrawal             | S   | None           | None                                   | APP-6           |
| C6  | Run the live-project checklist (§13.6) and record the results                     | P0   | Turns N items into facts            | S   | Owner access   | None                                   | Shim-only proof |
| C7  | Reject sandbox purchases by default; auth before body                             | P1   | No free Pro from test purchases     | XS  | None           | Closed-test purchases need the flag    | SEC-6           |
| C8  | Pin actions by SHA; checksum downloads; remove the keystore after signing         | P2   | Protects the signing key            | S   | None           | Pin maintenance                        | OPS-7           |
| C9  | Audit gate fails closed; scanner patterns; enable push protection                 | P2   | Checks that cannot pass by accident | S   | None           | None                                   | OPS-8, OPS-10   |
| C10 | Hide rarity until the day is final; server-side daily timer                       | P2   | Leaderboard integrity               | S   | Daily launched | None                                   | SEC-5, APP-13   |
| C11 | Update `docs/SECURITY-REVIEW.md` to the current migrations                        | P2   | An honest baseline                  | S   | C1 to C4       | None                                   | §13.5           |

### D. Product and feature improvements

| ID  | Recommendation                                                             | Prio | Benefit                          | Cx  | Depends on  | Risk                              | Reasoning |
| --- | -------------------------------------------------------------------------- | ---- | -------------------------------- | --- | ----------- | --------------------------------- | --------- |
| D1  | Feature-flag off everything in §11.2 for launch                            | P0   | A product the owner can support  | S   | Flags exist | Hidden code still needs upkeep    | §11       |
| D2  | Working invite links on a root domain                                      | P0   | The acquisition funnel           | S   | Name, id    | Re-verification on domain change  | PROD-2    |
| D3  | Resolve the age positioning in one direction                               | P0   | Store approval; legal clarity    | S   | Legal check | Narrower audience if 13+ strictly | OPS-16    |
| D4  | Review redesign: threshold on votes cast, earlier advance, shorter default | P1   | Faster, fairer rounds            | M   | A4, A7      | Needs playtesting                 | §9.2      |
| D5  | Reposition Pro around personalisation                                      | P1   | A hook ordinary hosts meet       | S   | Prices      | None                              | §8.2      |
| D6  | Real dictionaries, then relaunch the daily challenge                       | P2   | Credible solo retention          | L   | Licences    | Curation effort                   | §9.3      |
| D7  | Typo merge only for real typos                                             | P2   | Different answers stay different | S   | D6          | None                              | CORE-1    |
| D8  | Update the PRD to describe the product actually intended                   | P1   | One source of intent again       | S   | D1, D3, D5  | None                              | MAINT-3   |

### E. UX/UI improvements

| ID  | Recommendation                                              | Prio | Benefit                   | Cx  | Depends on  | Risk                   | Reasoning |
| --- | ----------------------------------------------------------- | ---- | ------------------------- | --- | ----------- | ---------------------- | --------- |
| E1  | In-game menu and Android back confirmation                  | P0   | Players can leave cleanly | S   | None        | None                   | §12       |
| E2  | Quick room; grouped advanced settings                       | P1   | Faster hosting            | S   | None        | None                   | §12       |
| E3  | Deferred onboarding for invitees                            | P1   | Invite conversion         | M   | Legal check | Consent order          | §8.1      |
| E4  | "Räknas inte" for answers; "Rapportera" for people          | P1   | Removes an ambiguity      | XS  | Copy review | None                   | §12       |
| E5  | Compact review rows above ten answers                       | P2   | Usable large rooms        | S   | D4          | None                   | §12       |
| E6  | Device pass: TalkBack, 200% font, keyboard on a small phone | P1   | Accessibility as claimed  | S   | A device    | May reveal layout work | §12       |

### F. Performance improvements

| ID  | Recommendation                                                            | Prio | Benefit                        | Cx  | Depends on     | Risk         | Reasoning |
| --- | ------------------------------------------------------------------------- | ---- | ------------------------------ | --- | -------------- | ------------ | --------- |
| F1  | Measure: STOPP latency, bytes per 50-player game, cold start              | P1   | Facts instead of a model       | S   | Live project   | None         | §6        |
| F2  | Compute review groups once per category and store them; length pre-filter | P1   | Removes the quadratic hot path | S   | None           | Parity tests | DB-9      |
| F3  | Jitter `advance_room`; host first                                         | P2   | No thundering herd             | XS  | None           | None         | APP-10    |
| F4  | Narrow the room selector in `RoomScreen`                                  | P2   | Fewer re-renders               | XS  | None           | None         | APP-11    |
| F5  | Set-based daily finalisation                                              | P3   | Scales past a few thousand     | S   | Daily launched | None         | DB-6      |
| F6  | Shorter retention for request counters; fewer writes per request          | P2   | Less write load and storage    | S   | C3             | None         | DB-7      |

### G. Testing and quality improvements

| ID  | Recommendation                                                              | Prio | Benefit                                | Cx  | Depends on | Risk                  | Reasoning |
| --- | --------------------------------------------------------------------------- | ---- | -------------------------------------- | --- | ---------- | --------------------- | --------- |
| G1  | Client-against-harness integration test for a full game                     | P0   | Catches contract breaks like APP-1     | M   | None       | Harness wiring        | §14.2     |
| G2  | First two-device playtest of a full default game, recorded in the checklist | P0   | Ground truth                           | XS  | A1         | None                  | PROD-1    |
| G3  | Run Maestro in CI against a local Supabase stack in Docker                  | P1   | Real end-to-end at no cost             | M   | None       | CI minutes            | §14.3     |
| G4  | Tests for background-at-deadline, reports-at-timer, disconnect-in-review    | P0   | Locks in the fixes of section A        | S   | A2, A4, A7 | None                  | §14.3     |
| G5  | Concurrency tests with explicit interleaving                                | P1   | Finds deadlocks the frozen clock hides | M   | B3         | Flakiness if careless | DB-3 to 5 |
| G6  | Adversarial vectors (§14.3, P2 row)                                         | P2   | Parity on the hard cases               | S   | A8 to A10  | None                  | CORE      |
| G7  | Retire presence-of-text checks; keep the high-value ones                    | P3   | Less ceremony to maintain              | S   | None       | None                  | MAINT-5   |

### H. Cost and operational improvements

| ID  | Recommendation                                                                   | Prio | Benefit                              | Cx  | Depends on    | Risk                          | Reasoning |
| --- | -------------------------------------------------------------------------------- | ---- | ------------------------------------ | --- | ------------- | ----------------------------- | --------- |
| H1  | Nightly encrypted `pg_dump` to off-site storage; test one restore                | P0   | Recoverable data                     | S   | Owner secrets | Key management                | OPS-4     |
| H2  | Migration deployment workflow with a smoke test                                  | P0   | Known live state; repeatable deploys | M   | Owner secrets | First run on a live project   | OPS-3     |
| H3  | Set the secrets; make keep-alive, usage alert and health jobs fail when unset    | P0   | Monitoring that monitors             | XS  | Owner         | None                          | OPS-5     |
| H4  | Gate `main`: pre-push hook, no cancel-in-progress, Pages after CI                | P0   | Every commit gets a verdict          | S   | None          | Slower pushes                 | OPS-1, 2  |
| H5  | `.gitattributes` and path fixes so the gate runs on Windows                      | P0   | The owner can verify                 | S   | None          | One-time line-ending churn    | MAINT-1   |
| H6  | Enable Sentry and PostHog keys for the closed test                               | P1   | Sight of crashes and funnels         | XS  | Owner         | Privacy docs already cover it | OPS-6     |
| H7  | Real release pipeline: automatic `versionCode`, fail on missing variables, cache | P1   | Repeatable store builds              | M   | Package id    | None                          | OPS-9     |
| H8  | Fill in `docs/COSTS.md` verification dates; add missing services                 | P2   | A cost plan that can be trusted      | XS  | None          | None                          | OPS-13    |
| H9  | Budget for a domain and a postal address                                         | P1   | Links and legal compliance           | XS  | Owner         | Small recurring cost          | §15.3     |

### I. Long-term opportunities

| ID  | Recommendation                                           | Prio | Benefit                     | Cx  | Depends on             | Risk                        | Reasoning |
| --- | -------------------------------------------------------- | ---- | --------------------------- | --- | ---------------------- | --------------------------- | --------- |
| I1  | Romania as a separate, deliberate launch                 | P3   | A second market on evidence | L   | Swedish retention data | Doubles the support load    | §11       |
| I2  | Account linking                                          | P2   | Durable identity            | M   | Google set-up          | Collects an e-mail          | APP-12    |
| I3  | A computer opponent or pass-and-play                     | P2   | Softens cold start          | L   | D6                     | Large surface               | §10       |
| I4  | Web play as a first-class "join without installing" path | P2   | Removes install friction    | M   | D2, CSP, policy        | Timer throttling in tabs    | §9.1      |
| I5  | Image share card                                         | P2   | Organic reach               | M   | Owner decision         | New dependency              | §10       |
| I6  | Subscription ("Club")                                    | P3   | Recurring revenue           | XL  | Retention evidence     | Conflicts with "fair price" | §8.4      |
| I7  | Classroom mode                                           | P3   | A distinct paying segment   | XL  | Age and privacy design | Under-13 data obligations   | §8.1      |

---

## 18. Recommended Product Roadmap

| Tier                   | Goal                           | Content                                                                                                                                                                                             | Exit criterion                                                                                        |
| ---------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **P0** Critical        | A game that friends can finish | Feature freeze. Game-loop fixes (A1 to A6). In-game menu (E1). Flags off (D1). Decisions on name, package id, domain, age positioning. Working invite links (D2). First playtests with real people. | Five different groups complete a default game on real phones without help, and say what annoyed them. |
| **P1** High value      | A launch the owner can support | Review redesign (D4). Quick room and deferred onboarding (E2, E3). Pro repositioned (D5). Abuse fixes (C1 to C5). Telemetry on. Closed test. Store listing, data-safety form, copy review.          | Closed test passes with crash-free sessions measured, not assumed; store submission accepted.         |
| **P2** Important later | Retention and reach            | Real dictionaries, then the daily challenge (D6, D7). Image share. Account linking. Web join. A bot.                                                                                                | Day-7 retention and invite conversion measured against the PRD targets.                               |
| **P3** Optional        | Expansion, on evidence only    | Romania. Packs. iOS. Subscription. Public rooms. Classroom mode.                                                                                                                                    | Each starts only with a written reason drawn from Swedish launch data.                                |

Why this order: P0 contains only things without which nothing else can be evaluated, plus the
choices that cannot be reversed after the first store upload. P1 is what makes the first
impression good and the operation safe. P2 features need a working core and real usage to tune
against. P3 items each multiply the owner's workload.

---

## 19. Recommended Technical Roadmap

| Stage                        | Work                                                                                                                                                                        | Items                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| **0. Stop the bleeding**     | Gate `main`, Pages after CI, Windows-portable gate. Stopgap for APP-1 through `app_config` only if a playtest must happen before the fix.                                   | H4, H5               |
| **1. Make the loop correct** | Heartbeat; background flush; visible failures; reports independent of "Klar"; closed-room state; server grace slack. Each with the test that would have caught it.          | A1 to A6, G1, G2, G4 |
| **2. Make it operable**      | Backups with one tested restore; migration workflow; secrets set and jobs failing loudly; telemetry keys; live-project checklist.                                           | H1, H2, H3, H6, C6   |
| **3. Make it evolvable**     | Tolerant response parsing; migration squash; sweep redesign; nickname and invisible-character fixes.                                                                        | B1, B2, B3, A9, A10  |
| **4. Harden against abuse**  | STOPP verification; report eligibility; budget bypass; retention gaps; consent sync; sandbox purchases.                                                                     | C1 to C5, C7         |
| **5. Prove the limits**      | Latency, egress and cold-start measurements; review-grouping fix; real end-to-end in CI; concurrency tests. Lower the Pro room limit if 50 players cannot be shown to work. | F1, F2, G3, G5       |
| **6. Release engineering**   | Release pipeline with automatic version codes; pinned actions; fail-closed audit gate; current security review and cost documents.                                          | H7, C8, C9, C11, H8  |
| **7. Later**                 | Deltas instead of full snapshots; backend endpoint indirection; set-based daily finalisation; removal of dead schema.                                                       | B4, B5, B7, F5       |

Stages 1 and 2 can run in parallel. Nothing in stage 3 or later should start before a real
playtest has happened.

---

## 20. Final Verdict and Next Steps

### Verdict

Kubi is a well-built codebase that is not yet a working product. Its architecture is sound for
the goal, its code is clean, and its security foundations are better than most projects of this
size. But the one path that matters, several people finishing a game on real phones, is broken
by a missing heartbeat, loses answers and reports in ordinary situations, and has never been
exercised end to end. Meanwhile, effort went into a second market, a web client, paid packs and
statistics that the product plan itself schedules for later.

The cause is structural, not a lack of skill: the build process rewards closing stories and
passing its own checks, and nothing in it requires contact with a device, a real backend or a
player.

| Dimension                   | Verdict                                                           |
| --------------------------- | ----------------------------------------------------------------- |
| Overall technical readiness | NEEDS MAJOR IMPROVEMENTS                                          |
| Overall product readiness   | NEEDS MAJOR IMPROVEMENTS                                          |
| Security readiness          | NEEDS MINOR IMPROVEMENTS (conditional on the live-project checks) |
| Production readiness        | NOT READY                                                         |

### Confidence and limits of this audit

- High confidence in the V findings; they are direct code traces or command results.
- The R findings come with file and line citations from a reviewer who read the code; I consider
  them probable, and each has a suggested test.
- I ran no SQL test, used no device and never contacted the live project. APP-1 in particular is
  a static trace: confirm it first, because it is cheap to confirm and it changes everything else.
- Product and market judgements are assessments. The repository holds no user evidence either way.

### Next steps, in order

1. **Play one full default game on two phones for more than five minutes.** This confirms or
   refutes APP-1 in ten minutes and will show what else the tests cannot.
2. **Freeze features.** No new story until the P0 list is closed.
3. **Fix the game loop** (A1 to A6) with the tests that would have caught each defect (G1, G4).
4. **Protect the data and the deployment path:** backups, migration workflow, gated `main`,
   secrets set (H1 to H5).
5. **Make the irreversible decisions:** trademark search, final name, package id, domain, age
   positioning, legal address.
6. **Hide what is not launching** behind the existing flags (D1) and bring the PRD back in line
   with the product you intend to ship (D8).
7. **Run the live-project checklist** (§13.6) and replace the stale security review.
8. **Put the game in front of five real groups** before the closed test, and let what they say
   reorder everything in P1.
