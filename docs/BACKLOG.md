# Bokstavsjakt · Backlog

> Source: `docs/PRD.md` v1.2 (§20 format). Project key **BJ**. 257 stories/tasks in 25 epics, 631 SP in total.
> Generated from the orchestrator outline; from now on this file is edited by hand, one status change per push.

## How to use this backlog

1. Work **one story per push**, in dependency order (see the [Phase summary](#phase-summary), which lists keys in an order where every story comes after its dependencies). A story is _Ready_ when its dependencies are DONE, its criteria are testable, a wireframe exists for UI stories (BJ-122) and no licence/cost question is open (PRD §14.6).
2. **Tests first** (PRD §14.1): turn each acceptance criterion into a failing test, then implement. The "Tests (write first)" line says where those tests live.
3. The commit subject starts with the key (`BJ-150: …`). The same push sets the story's **Status** (`TODO → DONE`, or `BLOCKED (reason)`).
4. New work gets the next free key (currently **BJ-493**); keys are never renumbered. Ambiguities go to `docs/OPEN-QUESTIONS.md` with the safest reversible choice.
5. Error codes in criteria are the exact strings of `docs/API.md` §5 (e.g. `pro_required`, `room_full`, `wrong_password`, `rate_limited`, `invalid_settings`, `not_host`, `too_late`, `custom_category_limit`, `set_limit`, `pack_required`).
6. **Definition of Done** for every story is PRD §14.7 (all criteria true and tested, coverage thresholds hold, docs updated, no warnings, no secrets, cost invariant, backlog updated, clean tree) plus the §14.13 invariants.

**Status legend:** `TODO` not started · `IN-PROGRESS` being built · `BLOCKED (reason)` cannot proceed, reason stated · `DONE` merged on `main` with CI green.

**Tracks** (who builds it; a story with `A+B` touches both):

| Track    | Owner / path                              | Scope                                                              |
| -------- | ----------------------------------------- | ------------------------------------------------------------------ |
| ORCH     | Orchestrator                              | Repo tooling, CI, cross-cutting checks and reviews                 |
| CORE     | `packages/game-core`, `packages/protocol` | Pure rules, JSON test vectors, zod schemas (100 % coverage)        |
| DB       | `supabase/`                               | Migrations, RLS, RPCs, Edge Functions, pg_cron, SQL tests          |
| APP      | `app/`                                    | Expo screens, client state, realtime client (≥ 95 % coverage)      |
| CONTENT  | `packages/content`, `pipeline/`           | Categories, dictionaries, profanity lists, avatars, sounds         |
| DOCS     | `docs/`, `web/`                           | ADRs, runbooks, privacy, capacity/costs, GitHub Pages, wireframes  |
| DIRECTOR | Product owner (human)                     | Accounts, store, legal, prices, approvals (**Assignee: Director**) |

**Types:** `Story` (user-visible or system behaviour, TDD) · `Task` (docs, process or Director work). **Priority:** Highest > High > Medium > Low. **Estimate:** story points 1/2/3/5 (nothing above 5).

## Epics

| Epic                                                               | Name                                                | Phases         | Stories | SP  | FRs covered                                                                                                                    |
| ------------------------------------------------------------------ | --------------------------------------------------- | -------------- | ------- | --- | ------------------------------------------------------------------------------------------------------------------------------ |
| [BJ-E00](#bj-e00--foundations)                                     | Foundations                                         | 0              | 24      | 60  | FR-011, FR-020, FR-021, FR-028, FR-052, FR-061, FR-095, FR-140, FR-160, FR-161                                                 |
| [BJ-E01](#bj-e01--onboarding-and-identity)                         | Onboarding and identity                             | MVP, v1.1      | 8       | 19  | FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-080, FR-090                                                                 |
| [BJ-E02](#bj-e02--home-and-navigation)                             | Home and navigation                                 | MVP, v1.1      | 4       | 8   | FR-010, FR-011, FR-012, FR-124                                                                                                 |
| [BJ-E03](#bj-e03--rooms-and-lobby)                                 | Rooms and lobby                                     | MVP, v2        | 12      | 38  | FR-002, FR-005, FR-020, FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-061, FR-092, FR-123, FR-124 |
| [BJ-E04](#bj-e04--round-play)                                      | Round play                                          | MVP, v1.1      | 9       | 22  | FR-030, FR-031, FR-032, FR-033, FR-034, FR-035, FR-090                                                                         |
| [BJ-E05](#bj-e05--validation)                                      | Validation                                          | MVP, v1.1      | 5       | 14  | FR-040, FR-041, FR-042, FR-043, FR-052                                                                                         |
| [BJ-E06](#bj-e06--results)                                         | Results                                             | MVP            | 3       | 5   | FR-050, FR-051                                                                                                                 |
| [BJ-E07](#bj-e07--categories-and-packs-paid-custom-categories)     | Categories and packs (paid custom categories)       | MVP, v1.1      | 7       | 19  | FR-060, FR-061, FR-062, FR-063, FR-064, FR-090, FR-121, FR-123, FR-124                                                         |
| [BJ-E08](#bj-e08--solo-modes-and-sharing)                          | Solo modes and sharing                              | MVP, v2        | 10      | 32  | FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077                                                                 |
| [BJ-E09](#bj-e09--social)                                          | Social                                              | MVP, v2        | 4       | 13  | FR-080, FR-081, FR-082, FR-083, FR-084, FR-092                                                                                 |
| [BJ-E10](#bj-e10--moderation-and-safety)                           | Moderation and safety                               | MVP            | 6       | 12  | FR-090, FR-091, FR-092, FR-093, FR-094, FR-095                                                                                 |
| [BJ-E11](#bj-e11--notifications)                                   | Notifications                                       | MVP, v1.1, v2  | 5       | 12  | FR-100, FR-101                                                                                                                 |
| [BJ-E12](#bj-e12--settings-privacy-and-account)                    | Settings, privacy and account                       | MVP            | 5       | 11  | FR-095, FR-110, FR-111, FR-112, FR-113                                                                                         |
| [BJ-E13](#bj-e13--purchases)                                       | Purchases                                           | MVP            | 4       | 9   | FR-028, FR-120, FR-121, FR-122, FR-123, FR-124                                                                                 |
| [BJ-E14](#bj-e14--statistics)                                      | Statistics                                          | MVP, v1.1      | 3       | 7   | FR-130, FR-131                                                                                                                 |
| [BJ-E15](#bj-e15--platforms)                                       | Platforms                                           | MVP, v1.1, v2  | 3       | 10  | FR-140, FR-141, FR-142                                                                                                         |
| [BJ-E16](#bj-e16--school-mode-v2)                                  | School mode (v2)                                    | v2             | 3       | 11  | FR-150, FR-151, FR-152                                                                                                         |
| [BJ-E17](#bj-e17--localisation)                                    | Localisation                                        | v2             | 2       | 8   | FR-161, FR-162                                                                                                                 |
| [BJ-E18](#bj-e18--release-and-store)                               | Release and store                                   | MVP, v1.1      | 11      | 13  | FR-095, FR-140, FR-160                                                                                                         |
| [BJ-E19](#bj-e19--quality-and-nfr-verification)                    | Quality and NFR verification                        | MVP, v1.1      | 18      | 35  | FR-025, FR-029, FR-080                                                                                                         |
| [BJ-E20](#bj-e20--brand-kubi)                                      | Brand: Kubi                                         | MVP, v1.1      | 14      | 23  | —                                                                                                                              |
| [BJ-E21](#bj-e21--kubi-club-later-version)                         | Kubi Club (later version)                           | MVP, v2        | 14      | 33  | FR-072, FR-120, FR-121, FR-123, FR-124                                                                                         |
| [BJ-E22](#bj-e22--românia-the-second-market)                       | România: the second market                          | MVP, v2, Later | 13      | 38  | FR-001, FR-010, FR-041, FR-070, FR-071, FR-122, FR-123, FR-161, FR-162                                                         |
| [BJ-E23](#bj-e23--audit-remediation)                               | Audit remediation                                   | MVP            | 53      | 110 | FR-033, FR-041, NFR-REL-1                                                                                                      |
| [BJ-E24](#bj-e24--more-countries-polska-česko-ελλάδα-magyarország) | More countries: Polska, Česko, Ελλάδα, Magyarország | Later          | 17      | 69  | FR-001, FR-010, FR-070, FR-071, FR-122, FR-161, FR-162                                                                         |

---

## BJ-E00 · Foundations

> Goal: a green, verified monorepo with the pure game rules, protocol, SQL harness, schema, app shell, design system, i18n and public web pages. Covers FR-011, FR-020, FR-021, FR-028, FR-052, FR-061, FR-095, FR-140, FR-160, FR-161. Also NFR-SEC-1, NFR-SEC-6, NFR-SEC-8, NFR-SEC-9, NFR-PRIV-4, NFR-ACC-2, NFR-COMP-1, NFR-MAINT-1, NFR-MAINT-2, NFR-MAINT-3, NFR-MAINT-4, NFR-MAINT-5, NFR-MAINT-6, LEG-1, LEG-5, CNT-3.

### BJ-101 · Import PRD, create backlog, open questions, ADR template

- **Type:** Task · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** none
- **Requirements:** §0, NFR-MAINT-4
- **Labels:** docs · **Track:** ORCH
- **Description:** Task: turn the PRD into the working backlog (`docs/BACKLOG.md`), seed `docs/OPEN-QUESTIONS.md` and add the ADR template, so every later push has a single source of truth (PRD §0).
- **Acceptance criteria:**
  1. `docs/BACKLOG.md` follows the §20 format: every story has Type/Priority/Phase/Estimate, Status, Depends on, Requirements, Labels + Track, Description, 3–7 acceptance criteria, "Tests (write first)" and DoD §14.7.
  2. The traceability matrix maps every `FR-`, `NFR-`, `LEG-` and `CNT-` ID found in `docs/PRD.md` to ≥ 1 story; a coverage script reports 100 % and 0 unknown IDs.
  3. No estimate is above 5 SP; dependencies form an acyclic graph and no story depends on a story of a later phase.
  4. `docs/OPEN-QUESTIONS.md` lists each ambiguity with the safest reversible choice taken; `docs/adr/0000-template.md` has Status, Context, Decision, Consequences, Alternatives.
- **Tests (write first):** Traceability/dependency check script (moved into `npm run verify` by BJ-102 as `scripts/check-backlog.mjs`).
- **Definition of Done:** §14.7

### BJ-102 · Monorepo tooling: npm workspaces, TS strict, ESLint zero-warnings, Prettier, Jest, `npm run verify`, CI workflow, secret scan, audit gate, unused-exports check

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-101
- **Requirements:** NFR-MAINT-1, NFR-MAINT-3, NFR-MAINT-5, NFR-MAINT-6, NFR-SEC-6, NFR-SEC-8
- **Labels:** infra, ci · **Track:** ORCH
- **Description:** As the builder, I want one `npm run verify` gate that runs identically locally and in CI, so a broken change never reaches `main` (PRD §14.4).
- **Acceptance criteria:**
  1. npm workspaces (`packages/*`, `app`, `supabase`, `pipeline`); `tsconfig.base.json` has `strict` + `noUncheckedIndexedAccess`; `npm run typecheck` covers every workspace.
  2. `eslint . --max-warnings 0` and `prettier --check .` run in verify; a fixture with one lint warning makes verify exit non-zero.
  3. Jest coverage thresholds: 100 % (statements, branches, functions, lines) for `game-core`, `protocol` and server code; ≥ 95 % for `app`; dropping below fails the run.
  4. GitHub Actions runs verify on every push to `main`, plus `audit:gate` (`npm audit`; every accepted advisory in `audit-accepted.json` needs a written `reason`) and the secret scan; a planted `sb_secret_…` string fails CI.
  5. `knip` fails on an unused export or unused dependency; `scripts/check-backlog.mjs` (traceability + DAG) runs in verify.
  6. Each production dependency is listed in `docs/DEPENDENCIES.md` with licence, size and reason; a check fails on an unlisted dependency (NFR-MAINT-5).
- **Tests (write first):** Script-level tests for `check-secrets`, `audit-gate`, `check-i18n` and `check-backlog` with passing and failing fixtures.
- **Definition of Done:** §14.7

### BJ-103 · ADRs: 0001 stack, 0002 client state (Zustand), 0003 payments (RevenueCat), 0004 environments (prod + flags), 0005 local notifications for reminders, 0006 SQL test harness on plain Postgres

- **Type:** Task · **Priority:** High · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-101
- **Requirements:** NFR-MAINT-4, D4, D6
- **Labels:** docs, adr · **Track:** DOCS
- **Description:** Task: record the architecture decisions already taken in the PRD as ADRs, so later agents do not re-litigate them (NFR-MAINT-4).
- **Acceptance criteria:**
  1. `docs/adr/0001-stack.md` (Expo + Supabase, RPC-first), `0002-client-state.md` (Zustand), `0003-payments.md` (RevenueCat, D4 default), `0004-environments.md` (single prod project + `app_config` flags unless a second free project exists, D6), `0005-local-reminders.md` (local scheduled notifications, OQ-2), `0006-sql-test-harness.md` (plain Postgres 16 + shims, OQ-3).
  2. Each ADR uses the template headings, has Status `Accepted` and lists ≥ 1 rejected alternative with the reason.
  3. `docs/OPEN-QUESTIONS.md` rows OQ-2, OQ-3, OQ-6 link to their ADR.
- **Tests (write first):** Docs check: every `docs/adr/*.md` contains the five template headings (part of `check-backlog`).
- **Definition of Done:** §14.7

### BJ-104 · game-core: alphabets and default letter pools per language (sv first)

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** §6.1, FR-161
- **Labels:** core · **Track:** CORE
- **Description:** As the game engine, I want alphabets and letter pools as per-language data, so Swedish is correct today and new languages are content additions (G5).
- **Acceptance criteria:**
  1. `alphabet('sv')` returns the 29 letters A–Z, Å, Ä, Ö in Swedish collation order; Å, Ä and Ö are distinct entries.
  2. `defaultPool('sv')` has 25 letters: everything except Q, W, X, Z; Å, Ä and Ö are included.
  3. A pool that is empty or contains a letter outside the alphabet is rejected by `validatePool` (`invalid_settings`).
  4. The language definition (alphabet, default pool, never-fold letters å/ä/ö, articles "en", "ett", "the") lives in a JSON data file; a fixture language loads without code changes.
- **Tests (write first):** Unit tests plus `test-vectors/alphabet.json` (shared with SQL in BJ-116).
- **Definition of Done:** §14.7

### BJ-105 · game-core: answer normalisation + JSON test vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-104
- **Requirements:** §6.5
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want answers compared the Swedish way, so "Göteborg" and "göteborg" match while å/ä/ö are never folded (§6.5).
- **Acceptance criteria:**
  1. `normalize` applies Unicode NFC, then sv-SE lower-casing ("ÅSA" → "åsa").
  2. It trims, collapses internal whitespace and strips leading/trailing punctuation (" ¡Malmö!! " → "malmö").
  3. Non-Swedish diacritics fold (é→e, è→e, ü→u, ø→ö, æ→ä); å, ä, ö never fold ("Ål" stays "ål").
  4. A leading article "en", "ett" or "the" is removed for comparison only ("en älg" → "älg"; "Enköping" unchanged).
  5. `test-vectors/normalize.json` holds ≥ 30 pinned cases; the original text is never altered for display.
- **Tests (write first):** Vector-driven Jest tests at 100 % coverage; the same JSON is consumed by the SQL suite in BJ-116.
- **Definition of Done:** §14.7

### BJ-106 · game-core: duplicate matching (Damerau-Levenshtein OSA, ≥6 chars, ≤1) + vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-105
- **Requirements:** §6.5
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want obvious typos of longer words treated as the same answer, so shared answers score 5 fairly (§6.5 rule 5).
- **Acceptance criteria:**
  1. `isSameAnswer(a, b)` is true when the normalised forms are equal.
  2. It is also true when both normalised forms have ≥ 6 characters (code points) and their Damerau-Levenshtein (optimal string alignment) distance is ≤ 1.
  3. Pinned: "Göteborg"/"Goteborg" same; "Ål"/"Al" different; "Malmö"/"Malmo" different (5 chars); "Stockhlom"/"Stockholm" same (transposition); distance 2 different.
  4. `groupDuplicates(answers)` returns deterministic groups (connected components of `isSameAnswer`, ordered by first occurrence, OQ-26) used for "×N" badges and scoring.
- **Tests (write first):** `test-vectors/same-answer.json` and `grouping.json`, run in TS and SQL.
- **Definition of Done:** §14.7

### BJ-107 · game-core: answer sanitisation (trim, collapse, 40 chars) and first-letter rule + vectors for every letter incl. Å/Ä/Ö vs A/O

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-105
- **Requirements:** §6.4
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want answers cleaned and the first-letter rule applied automatically, so "Åmål" never counts for A (§6.4).
- **Acceptance criteria:**
  1. `sanitizeAnswer` trims and collapses whitespace; answers longer than 40 characters are rejected by the schema (`invalid_payload`), inputs cap at 40.
  2. `startsWithLetter(answer, letter)` is checked after normalisation: "Ål" valid for Å not A, "Örebro" valid for Ö not O, "Ett äpple" valid for Ä.
  3. A wrong-letter answer gets `autoInvalidReason = 'wrong_letter'` (shown "fel bokstav", struck through, not reportable); an empty answer gets status `empty`, scores 0 and is hidden from validation.
  4. Vectors cover every letter of the sv alphabet, including Å/Ä/Ö versus A/O.
- **Tests (write first):** `test-vectors/first-letter.json` (≥ 60 cases) shared with SQL.
- **Definition of Done:** §14.7

### BJ-108 · game-core: letter draw without repetition until pool exhausted (injectable RNG)

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-104
- **Requirements:** §6.1
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want a fair letter draw that does not repeat, so games feel varied (§6.1).
- **Acceptance criteria:**
  1. `drawLetter(pool, used, rng)` draws uniformly from `pool − used`; with an injected seeded RNG the result is deterministic.
  2. No letter repeats within a game until the pool is exhausted; then `used` resets and drawing continues.
  3. Over 100 000 seeded draws from the default sv pool each letter's frequency is within ±5 % of uniform.
  4. An empty pool throws `invalid_settings`; the production RNG adapter is cryptographic (server: `gen_random_bytes`).
- **Tests (write first):** Unit tests with a seeded RNG and a distribution test.
- **Definition of Done:** §14.7

### BJ-109 · game-core: validity decision (>50 % eligible reviewers, ties valid, self-report ignored, host override) + vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** §6.6
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want a clear majority rule for reported answers, so validation is fair in rooms of 2 to 50 (§6.6).
- **Acceptance criteria:**
  1. An answer is invalid iff reports > 50 % of eligible reviewers (active players other than the author); exactly 50 % stays valid.
  2. 2 players: one report invalidates; 5 players: 3 of 4 reports invalidate (Gherkin §18), 2 of 4 do not; 50 players: 25 of 49 invalidate, 24 do not.
  3. Self-reports and reports from non-eligible players (left, late joiners not in the round) are ignored.
  4. Auto-invalid answers stay invalid and cannot be reported; a host override (valid/invalid) beats reports.
- **Tests (write first):** `test-vectors/validity.json` covering 2, 3, 4 and 50 players, ties, self-report and override.
- **Definition of Done:** §14.7

### BJ-110 · game-core: category scoring (10/5/0, optional 15 sole survivor), round/game totals, shared placements + vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-106, BJ-109
- **Requirements:** §6.7, FR-052
- **Labels:** core · **Track:** CORE
- **Description:** As a player, I want scoring computed exactly per §6.7, so results are predictable and identical on client and server.
- **Acceptance criteria:**
  1. Valid and unique in the category → 10; valid and shared with ≥ 1 other player (per `isSameAnswer`) → 5; invalid, empty or wrong letter → 0.
  2. With "Ensam kvar" on, a category where exactly one player has a valid answer scores 15 for that answer; off by default.
  3. Round total = sum over categories; game total = sum over rounds.
  4. Placements use shared ranks for ties (scores 50, 50, 40 → places 1, 1, 3).
  5. Invalid answers never make a valid answer "shared".
- **Tests (write first):** `test-vectors/scoring.json` (unique, shared, invalid, empty, 15-point rule, ties), run in TS and SQL.
- **Definition of Done:** §14.7

### BJ-111 · game-core: room state machine guard `nextState` + vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** §6.9
- **Labels:** core · **Track:** CORE
- **Description:** As the server, I want one guard that knows every legal room transition, so no room can enter an impossible state (§6.9).
- **Acceptance criteria:**
  1. `nextState(state, event, ctx)` allows exactly the transitions of the §6.9 diagram; any other pair returns `wrong_state`.
  2. LOBBY → LETTER_REVEAL requires a host request and ≥ 2 players (`not_enough_players`).
  3. COLLECTING → VALIDATING only when `now ≥ deadline + 3 s`; ROUND_RESULTS goes to LETTER_REVEAL if rounds remain, else GAME_OVER.
  4. LOBBY → CLOSED when empty or idle 30 min; GAME_OVER → CLOSED after 30 min idle; GAME_OVER → LOBBY on rematch.
  5. Every accepted transition returns `stateVersion + 1`.
- **Tests (write first):** `test-vectors/state-machine.json` enumerating all state × event pairs.
- **Definition of Done:** §14.7

### BJ-112 · game-core: room settings model, defaults, free/Pro limits, room code alphabet + generator, password rules

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-104
- **Requirements:** FR-020, FR-021, FR-028, FR-061, §8.2
- **Labels:** core · **Track:** CORE
- **Description:** As a host, I want one settings model with defaults and free/Pro limits, so client and server agree on what a room may contain (FR-020).
- **Acceptance criteria:**
  1. Defaults: rounds 5 (1–20), time preset `normal` 90 s (60/90/120/180), STOPP rule `all_filled`, 8 categories (3–15), review timer 20 s (10/20/30/host), host override off, chat `phrases`, "Ensam kvar" off, late-join score `zero`, max players 10.
  2. `validateSettings(s, { hostIsPro })`: max players 2–10 free, 2–50 Pro, above 10 without Pro → `pro_required`; other out-of-range values → `invalid_settings` with the field path.
  3. Custom categories: > 3 without Pro → `custom_category_limit`; names 2–30 chars and unique case-insensitively (`invalid_settings`).
  4. Password optional, 4–12 characters (`invalid_settings`).
  5. `generateRoomCode(rng)` returns 6 characters from the 31-char alphabet A–Z + 2–9 without 0/O/1/I/L.
- **Tests (write first):** Table-driven unit tests and `test-vectors/settings.json` reused by SQL validation in BJ-150.
- **Definition of Done:** §14.7

### BJ-113 · packages/protocol: zod schemas for every RPC payload and realtime event (`{type, roomId, stateVersion, payload}`), strict (unknown keys rejected), contract tests, protocol_version

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-112
- **Requirements:** §12.3, NFR-SEC-9
- **Labels:** protocol · **Track:** CORE
- **Description:** As a developer, I want strict zod schemas for every RPC payload and realtime event, so client and server cannot drift (§12.3, `docs/API.md`).
- **Acceptance criteria:**
  1. Every RPC in `docs/API.md` §3 has request and response schemas; every event is `{ type, roomId, stateVersion, payload }`.
  2. Schemas are `.strict()`: unknown keys fail with `invalid_payload`.
  3. Event types: `state_changed`, `player_joined`, `player_left`, `stop_pressed`, `review_progress`, `chat`, `reaction`; each has a fixture in `packages/protocol/fixtures/`.
  4. `PROTOCOL_VERSION` is exported; a JSON-schema snapshot test fails on any schema change unless the version is bumped.
- **Tests (write first):** Contract tests over fixtures (valid and invalid), 100 % coverage.
- **Definition of Done:** §14.7

### BJ-114 · Supabase SQL test harness: plain Postgres, auth/realtime/cron shims, migration runner, Jest helpers (asUser), CI Postgres service

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** §13 SQL, NFR-MAINT-2
- **Labels:** backend, sql, ci · **Track:** DB
- **Description:** As a developer, I want SQL tests against a real Postgres without Docker, so RLS and RPCs are tested in CI (§13, OQ-3).
- **Acceptance criteria:**
  1. A migration runner applies `supabase/migrations/*.sql` in order to a fresh database per test file; a re-run on the same database is a no-op.
  2. Shims provide `auth.uid()` (from `request.jwt.claims`), `auth.users`, roles `anon`/`authenticated`/`service_role`, `realtime.send` (captures messages into a table) and `cron.schedule` (records jobs).
  3. Jest helpers `asUser(uid)`, `asAnon()`, `asService()` and a `now()` override for time-travel tests.
  4. CI runs the SQL suite against a Postgres 16 service container; `npm run verify` runs it locally.
  5. A check fails if a public SQL function has no test that calls it (NFR-MAINT-2 proxy for SQL coverage).
- **Tests (write first):** Self-tests of the harness: shim behaviour, isolation between parallel files.
- **Definition of Done:** §14.7

### BJ-115 · DB schema for all §12.2 tables, RLS enabled deny-by-default on every table, grants

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-114
- **Requirements:** §12.2, NFR-SEC-1
- **Labels:** backend, sql, security · **Track:** DB
- **Description:** As the server, I want the full data model with Row Level Security denying everything by default, so clients only see what they may (§12.2, NFR-SEC-1).
- **Acceptance criteria:**
  1. Migrations create every §12.2 table (`profiles` … `app_config`) with keys and indexes.
  2. A test asserts `relrowsecurity = true` for every table in `public`; `anon`/`authenticated` have no INSERT/UPDATE/DELETE grants on any table.
  3. All writes go through `security definer` functions with `set search_path = ''`.
  4. A non-member cannot select a room, its players or rounds; a user reads only their own profile row plus co-members' nickname/avatar.
  5. Answers of other players are not selectable before the round's COLLECTING state ends (`answers_hidden` via RPC).
- **Tests (write first):** SQL tests for each table: one allowed and one denied read per role.
- **Definition of Done:** §14.7

### BJ-116 · SQL parity: `bj.normalize`, `bj.is_same_answer`, `bj.starts_with_letter`, `bj.decide_validity`, `bj.score_category` pass the shared JSON test vectors

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-110, BJ-115
- **Requirements:** §12.4
- **Labels:** backend, sql · **Track:** DB
- **Description:** As the server, I want SQL implementations of the core rules that pass the same JSON vectors as `game-core`, so scoring cannot drift (§12.4).
- **Acceptance criteria:**
  1. `bj.normalize`, `bj.is_same_answer`, `bj.starts_with_letter`, `bj.decide_validity` and `bj.score_category` exist in SQL/plpgsql.
  2. The SQL suite loads every file in `packages/game-core/test-vectors/` and all cases pass.
  3. Damerau-Levenshtein (OSA) is implemented in plpgsql; diacritic folding uses the language data table (no `unaccent`), and no extension beyond `pgcrypto` is needed.
  4. Adding a vector to the JSON automatically adds a SQL test case (no hand copying).
- **Tests (write first):** Vector-driven SQL tests in Jest.
- **Definition of Done:** §14.7

### BJ-117 · Expo app shell: Expo SDK 58, Expo Router, TS strict, jest-expo + RNTL, coverage thresholds, Supabase client config from public env

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** FR-140, NFR-COMP-1, NFR-MAINT-3, NFR-MAINT-1
- **Labels:** app · **Track:** APP
- **Description:** As a developer, I want an Expo app shell with routing, tests and Supabase config, so UI stories start from a green baseline (FR-140).
- **Acceptance criteria:**
  1. Expo SDK 58 + Expo Router + TypeScript strict; `app/app/_layout.tsx` renders a placeholder home.
  2. jest-expo + React Native Testing Library run in verify with the ≥ 95 % coverage threshold.
  3. The Supabase client reads only `EXPO_PUBLIC_SUPABASE_URL` and the publishable key; a test fails if a service-role key pattern appears in app config.
  4. `minSdkVersion` follows the Expo SDK default (NFR-COMP-1); recorded in ADR-0001.
- **Tests (write first):** Render test of the root layout; config test for env handling.
- **Definition of Done:** §14.7

### BJ-118 · Design tokens (Folkkonst) light + dark theme, bundled Rubik + Nunito Sans, core components (Button with offset shadow, LetterTile, TopBar with wheat stripe, Card, TextField)

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-117
- **Requirements:** §9.2, NFR-ACC-2
- **Labels:** app, design · **Track:** APP
- **Description:** As a player, I want a warm, original "Folkkonst" look that is readable, so the game feels Swedish and accessible (§9.2).
- **Acceptance criteria:**
  1. Light tokens exactly as §9.2 (Dalaröd `#B3261E`, Allmogeblå `#234E8C`, Vete `#F2C14E`, Löv `#3F7D3A`, Linne `#F7F1E6`, Tjära `#2A1E17`, textMuted `#6A584C`, danger `#F6DCD9`/`#8E1D17`) plus dark tokens from BJ-123.
  2. A contrast test computes every declared text/background pair: ≥ 4.5:1, ≥ 3:1 for large text, in both themes.
  3. Rubik 700–800 and Nunito Sans 400–800 are bundled (no runtime font fetch); licences in `docs/LICENSES.md`.
  4. Button has a 2–3 px Tjära outline, `4px 4px 0` hard shadow, 8–10 px radius and a ≥ 48 dp tap target; LetterTile is Dalaröd with a wheat ring; TopBar has the wheat stripe.
  5. Every component exposes `accessibilityRole` and a label prop.
- **Tests (write first):** Token contrast test, component render/snapshot tests, a11y queries.
- **Definition of Done:** §14.7

### BJ-119 · i18n framework (sv default, en) with typed keys + CI hard-coded-string check

- **Type:** Story · **Priority:** Highest · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-117
- **Requirements:** FR-160, §9.4
- **Labels:** app, i18n · **Track:** APP
- **Description:** As a player, I want all text in Swedish (and English), never hard-coded, so copy is reviewable and new languages are possible (FR-160).
- **Acceptance criteria:**
  1. `app/src/i18n/sv.ts` is the default and typed source of keys; `en.ts` must have the identical key set (type error otherwise).
  2. `npm run check:i18n` fails on JSX text or user-facing prop literals in `app/`; `// i18n-ignore` is the only escape hatch.
  3. The language follows Settings (Svenska/English) and switches at runtime without restart.
  4. Copy uses "du" form and Swedish words ("Rum", not "Lobby") per §9.4.
- **Tests (write first):** Unit tests for the key parity and the checker with failing fixtures.
- **Definition of Done:** §14.7

### BJ-120 · GitHub Pages site: privacy policy sv/en, terms sv/en, join-link fallback `/r/<CODE>`, `assetlinks.json` placeholder

- **Type:** Story · **Priority:** High · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-101
- **Requirements:** NFR-PRIV-4, FR-011, LEG-1, FR-095
- **Labels:** web · **Track:** DOCS
- **Description:** As a visitor without the app, I want public pages for privacy, terms and room links, so links and the store listing always work (NFR-PRIV-4).
- **Acceptance criteria:**
  1. `web/` builds to GitHub Pages with `/integritet` and `/privacy` (sv/en privacy policy), `/villkor` and `/terms`.
  2. `/r/<CODE>` shows the code, tries `bokstavsjakt://r/<CODE>` and links to Google Play; an invalid code shows a friendly message.
  3. `/.well-known/assetlinks.json` exists with a placeholder fingerprint (Director fills it, BJ-334).
  4. No third-party scripts, fonts or trackers; a CI link check passes.
- **Tests (write first):** Static-site tests (HTML validation, link check, code-parsing unit test).
- **Definition of Done:** §14.7

### BJ-121 · Licence tracking: `docs/LICENSES.md` generated from content metadata; fonts/avatars/sounds entries

- **Type:** Story · **Priority:** High · **Phase:** 0 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** LEG-5, CNT-3
- **Labels:** content, legal · **Track:** CONTENT
- **Description:** As the owner, I want every third-party asset licence tracked automatically, so we can prove commercial-use rights (LEG-5, CNT-3).
- **Acceptance criteria:**
  1. `scripts/gen-licenses` builds `docs/LICENSES.md` from content metadata (source, licence, retrieval date, item count) plus manual entries for fonts (OFL), avatars and sounds.
  2. CI fails if `docs/LICENSES.md` is stale or if a bundle lacks a licence field or uses a licence not on the allow-list (CC0, CC BY, CC BY-SA, OFL, Unicode, MIT, Apache-2.0).
  3. Share-alike obligations (e.g. Folkets lexikon CC BY-SA) are stated next to the derived item.
  4. The app's licence screen (BJ-253) reads the same generated JSON.
- **Tests (write first):** Generator unit tests with fixture metadata; stale-file check.
- **Definition of Done:** §14.7

### BJ-122 · Wireframes for the 19 key screens in `docs/design/`

- **Type:** Task · **Priority:** High · **Phase:** 0 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-101
- **Requirements:** §9.3
- **Labels:** design · **Track:** DOCS
- **Description:** Task: wireframe the 19 key screens of §9.3 in `docs/design/`, so UI stories meet the Definition of Ready.
- **Acceptance criteria:**
  1. One file per screen (`docs/design/NN-name.md` with an SVG or ASCII wireframe) for all 19 screens, including error/empty states (offline, room full, room closed, wrong password, kicked, banned, version too old).
  2. Primary actions sit in the lower half; tap targets ≥ 48 dp; 50-player lists shown compact.
  3. Each wireframe names the i18n keys and states it needs; no upsell on letter reveal, answering, STOPP, validation or podium screens.
  4. Nothing resembles a competitor layout (§1.1).
- **Tests (write first):** Docs check: 19 wireframe files exist and are linked from `docs/design/README.md`.
- **Definition of Done:** §14.7

### BJ-123 · Dark theme design story (folk-blue background, wheat/red accents) with contrast table

- **Type:** Task · **Priority:** Medium · **Phase:** 0 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-122
- **Requirements:** §9.2, NFR-ACC-2
- **Labels:** design · **Track:** DOCS
- **Description:** Task: design the dark theme from the Folkkonst family before implementing it (§9.2).
- **Acceptance criteria:**
  1. `docs/design/dark-theme.md` defines dark tokens (deep folk-blue background, wheat and red accents) for every light token.
  2. A contrast table lists each text/background pair with its ratio; all ≥ 4.5:1 (≥ 3:1 large text).
  3. Valid/invalid states use icon + text, not colour alone.
- **Tests (write first):** The table is consumed by the BJ-118 contrast test.
- **Definition of Done:** §14.7

### BJ-124 · Director: create Supabase project, enable anonymous sign-in, set GitHub/Supabase secrets

- **Type:** Task · **Priority:** Highest · **Phase:** 0 · **Estimate:** 1 SP
- **Status:** IN-PROGRESS (AC1 done: project `pumdkeykuzzxyunorqhf` in eu-north-1, anonymous sign-ins on, all migrations + seed applied; AC4: no second free project, the org has 2 active; AC2 GitHub secrets pending)
- **Assignee:** Director
- **Depends on:** BJ-115
- **Requirements:** NFR-SEC-6
- **Labels:** ops · **Track:** DIRECTOR
- **Description:** Task (Director): create the production Supabase project and secrets, so server stories can deploy.
- **Acceptance criteria:**
  1. A free-plan Supabase project exists in an EU region (preferably Stockholm), anonymous sign-ins enabled.
  2. GitHub Actions secrets set: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`; nothing secret is pasted in chat or committed.
  3. Only the project URL and publishable key are shared with Claude Code for client config.
  4. The Director confirms whether a second free project is available for staging (D6, ADR-0004).
- **Tests (write first):** CI smoke job connects with the secrets and lists migrations (no data written).
- **Definition of Done:** §14.7

---

## BJ-E01 · Onboarding and identity

> Goal: a new player is ready to play in seconds, anonymously, with age and consent respected. Covers FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-080, FR-090. Also NFR-PRIV-1, NFR-PRIV-2, NFR-ACC-4, NFR-OBS-1, LEG-2, LEG-3, LEG-5.

### BJ-130 · Anonymous sign-in on first launch + `ensure_profile` RPC

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-115, BJ-117
- **Requirements:** FR-003, NFR-PRIV-1
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a new player, I want to play without signing up, so I can join friends within 60 s (FR-003).
- **Acceptance criteria:**
  1. On first launch without a session the app calls `signInAnonymously`; the session persists across restarts.
  2. `ensure_profile` creates exactly one `profiles` row; calling it twice returns the same row.
  3. No e-mail, phone or other identifier is stored (NFR-PRIV-1).
  4. Offline at first launch shows the offline state and retries with backoff.
- **Tests (write first):** SQL tests for `ensure_profile` idempotency; app test with a mocked auth client.
- **Definition of Done:** §14.7

### BJ-131 · `update_profile` RPC (nickname 2–16, profanity filtered, avatar id validated, settings jsonb)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-130, BJ-230
- **Requirements:** FR-002, FR-090, LEG-3
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want to set a nickname, avatar and settings that the server validates, so names stay clean (FR-002, FR-090).
- **Acceptance criteria:**
  1. `update_profile` sanitises the nickname; < 2 or > 16 characters → `invalid_nickname`.
  2. A nickname caught by the profanity filter → `profanity`.
  3. An avatar id outside the avatar set → `invalid_avatar`.
  4. `settings` is schema-validated; unknown keys → `invalid_payload`; a user can only update their own row.
- **Tests (write first):** SQL tests for each error code and the happy path.
- **Definition of Done:** §14.7

### BJ-132 · Original avatar set (≥ 24 original SVG folk-art avatars) + licence entry

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-121
- **Requirements:** FR-002, LEG-5, §9.2
- **Labels:** content, design · **Track:** CONTENT
- **Description:** As a player, I want to pick from ≥ 24 original folk-art avatars, so I can express myself without copied art (FR-002, LEG-5).
- **Acceptance criteria:**
  1. ≥ 24 original SVG avatars with stable ids (`av01`…), drawn in the Folkkonst style; no copied kurbits or maker-specific Dala horses.
  2. Each avatar has a Swedish accessibility label.
  3. Total avatar asset size ≤ 300 KB; licence entry "original work" in `docs/LICENSES.md`.
  4. The avatar id list is exported for server validation (BJ-131).
- **Tests (write first):** Content tests: count, unique ids, size budget, labels present.
- **Definition of Done:** §14.7

### BJ-133 · Onboarding intro cards (≤ 3, skippable)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-118, BJ-119
- **Requirements:** FR-001, NFR-ACC-4
- **Labels:** app · **Track:** APP
- **Description:** As a first-time player, I want at most 3 short intro cards I can skip, so I learn the rules quickly (FR-001).
- **Acceptance criteria:**
  1. First launch shows ≤ 3 cards; "Hoppa över" is available on every card.
  2. The cards never show again once finished or skipped (persisted flag).
  3. Animations respect reduced motion; all text comes from i18n.
- **Tests (write first):** Component tests for show-once, skip and reduced motion.
- **Definition of Done:** §14.7

### BJ-134 · Nickname and avatar picker screen

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-131, BJ-132
- **Requirements:** FR-002
- **Labels:** app · **Track:** APP
- **Description:** As a new player, I want to choose a nickname and avatar on one screen, so I am ready to play in seconds (FR-002).
- **Acceptance criteria:**
  1. Nickname field enforces 2–16 characters with a live counter; "Fortsätt" is disabled until valid.
  2. Server errors (`invalid_nickname`, `profanity`) are shown in friendly Swedish.
  3. The avatar grid shows ≥ 24 avatars with selection state announced to screen readers.
  4. From first launch to the home screen takes ≤ 4 taps after the intro (60-second promise).
- **Tests (write first):** Component tests for validation, error mapping and a11y.
- **Definition of Done:** §14.7

### BJ-135 · Age confirmation (13+) and its effects on chat/public rooms

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-133
- **Requirements:** FR-005, LEG-2, FR-080
- **Labels:** app, backend · **Track:** APP+DB
- **Description:** As a parent, I want an age confirmation that keeps under-13s out of free text, so the app is safe for families (FR-005, LEG-2).
- **Acceptance criteria:**
  1. First launch asks "Jag är 13 år eller äldre" (Ja/Nej); the answer is stored as `profiles.age_confirmed` via `update_profile`.
  2. With "Nej": free-text chat and public rooms are hidden in the UI, and the server rejects free text from that user.
  3. With "Nej": no analytics or crash reporting is initialised (no profiling of minors) and the consent dialog is skipped.
  4. The choice can be revisited in Settings.
- **Tests (write first):** Component tests for both paths; SQL test that `send_chat` with text from an unconfirmed profile fails.
- **Definition of Done:** §14.7

### BJ-136 · Consent dialog + consent-gated analytics wrapper (PostHog EU via HTTP, documented event list, no PII)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-133
- **Requirements:** FR-006, NFR-OBS-1, NFR-PRIV-2, LEG-2
- **Labels:** app, privacy · **Track:** APP
- **Description:** As a player, I want to choose whether analytics and crash reports are sent, so my privacy is respected (FR-006).
- **Acceptance criteria:**
  1. A consent dialog (Godkänn / Avböj / Läs mer) appears before any analytics or crash SDK initialises; nothing is sent before a choice.
  2. The analytics wrapper is a no-op without consent or without a PostHog key (OQ-5); EU host; person profiles and IP capture disabled.
  3. Only the documented events are allowed: `app_open`, `room_created`, `room_joined` (source code/link/QR), `game_started`, `round_completed`, `game_completed`, `daily_started`, `daily_completed`, `store_viewed`, `purchase_completed`, `limit_hit`, `report_sent`.
  4. An event payload containing answer text, nicknames or chat fails the schema.
  5. Consent is changeable in Settings and takes effect immediately.
- **Tests (write first):** Unit tests for the wrapper (gated, allow-list, payload schema); component test for the dialog.
- **Definition of Done:** §14.7

### BJ-137 · Optional Google account linking (keeps Pro and stats)

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-130
- **Requirements:** FR-004
- **Labels:** app, backend · **Track:** APP+DB
- **Description:** As a player, I want to link a Google account, so Pro and stats follow me to a new phone (FR-004).
- **Acceptance criteria:**
  1. Linking keeps the same user id; Pro, stats and saved sets are retained.
  2. Signing in with the linked account on a new device restores the profile.
  3. Pro restore still works through the store without an account.
- **Tests (write first):** App tests with a mocked auth client; SQL test that linking does not change ownership.
- **Definition of Done:** §14.7

---

## BJ-E02 · Home and navigation

> Goal: one-tap entry to every mode, deep links straight into rooms, and friendly error states. Covers FR-010, FR-011, FR-012, FR-124. Also NFR-REL-6.

### BJ-140 · Home screen: Skapa rum, Gå med, Dagens utmaning, Öva själv, Profil/Inställningar

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-118, BJ-119
- **Requirements:** FR-010
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a clear home screen, so I can start or join a game in one tap (FR-010).
- **Acceptance criteria:**
  1. Buttons: Skapa rum, Gå med, Dagens utmaning, Öva själv, and Profil/Inställningar.
  2. Primary actions are in the lower half; tap targets ≥ 48 dp; each has a Swedish screen-reader label.
  3. An offline banner shows when there is no connection; offline-capable entries (Öva själv) stay enabled.
  4. No purchase prompt on the home screen except the store entry point.
- **Tests (write first):** Component tests for layout, a11y labels and offline state.
- **Definition of Done:** §14.7

### BJ-141 · Deep links `https://<domain>/r/<CODE>` and `bokstavsjakt://r/<CODE>` into the join flow

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-157, BJ-120
- **Requirements:** FR-011
- **Labels:** app · **Track:** APP
- **Description:** As an invited friend, I want a link to open the app straight into the room, so joining takes seconds (FR-011).
- **Acceptance criteria:**
  1. `https://<domain>/r/<CODE>` (App Links) and `bokstavsjakt://r/<CODE>` open the join flow with the code filled in.
  2. If onboarding is not done, onboarding runs first and then continues to the join flow.
  3. An invalid or closed room code shows the matching error state.
  4. `room_joined` is tracked with source `link` (if consented).
- **Tests (write first):** Router tests for both URL forms and the deferred-onboarding path.
- **Definition of Done:** §14.7

### BJ-142 · Senaste rum (last 5 open rooms)

- **Type:** Story · **Priority:** Low · **Phase:** v1.1 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-157
- **Requirements:** FR-012
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want my last 5 rooms listed, so I can rejoin quickly (FR-012).
- **Acceptance criteria:**
  1. The 5 most recent rooms are stored locally (code, name of host, time).
  2. Only rooms still open are shown (checked via RPC); closed ones are removed.
  3. Tapping a row rejoins through `join_room`.
- **Tests (write first):** Component and storage tests.
- **Definition of Done:** §14.7

### BJ-332 · Error and empty states (offline, room full, room closed, wrong password, kicked, banned, version too old)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-157, BJ-304
- **Requirements:** §9.3, FR-124, NFR-REL-6
- **Labels:** app, ux · **Track:** APP
- **Description:** As a player, I want clear, friendly error and empty states, so I always know what to do next (§9.3 #19).
- **Acceptance criteria:**
  1. Screens/states for offline, room full, room closed, wrong password, kicked, banned and version too old, each with a next action.
  2. Copy is friendly Swedish, never mocking; room full includes the gentle Pro note only outside play.
  3. Every state is reachable in component tests from its error code.
- **Tests (write first):** Component tests mapping each error code to its state.
- **Definition of Done:** §14.7

---

## BJ-E03 · Rooms and lobby

> Goal: players can create, join and manage rooms of 2–10 (free) or up to 50 (Pro host) players, robust to drops. Covers FR-002, FR-005, FR-020, FR-021, FR-022, FR-023, FR-024, FR-025, FR-026, FR-027, FR-028, FR-029, FR-061, FR-092, FR-123, FR-124. Also NFR-PERF-1, NFR-PERF-3, NFR-SCALE-1, NFR-REL-2, NFR-REL-3, NFR-SEC-2, NFR-SEC-4, NFR-SEC-5, NFR-SEC-9.

### BJ-150 · `create_room` RPC: settings validation, unique code, Pro-only >10 players (`pro_required`), password hashed (pgcrypto), rate limit 10/h

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-115, BJ-112
- **Requirements:** FR-020, FR-021, FR-028, FR-123, NFR-SEC-4, NFR-SEC-5, FR-061, NFR-SEC-2
- **Labels:** backend, security · **Track:** DB
- **Description:** As a host, I want to create a room with validated settings, so my friends can join and the server enforces the rules (FR-020).
- **Acceptance criteria:**
  1. `create_room({ settings, password? })` returns a `RoomSnapshot` with a unique 6-char code from the unambiguous alphabet (retry on collision among open rooms); state LOBBY, `stateVersion` 1, caller is host and first player.
  2. `maxPlayers` > 10 without the Pro entitlement → `pro_required`; 50 with Pro succeeds; > 50 → `invalid_settings`.
  3. Out-of-range settings (rounds 0/21, 2 or 16 categories, a 3-char password, unknown preset) → `invalid_settings`; > 3 custom categories without Pro → `custom_category_limit`.
  4. The password is stored as a bcrypt hash (`pgcrypto crypt(…, gen_salt('bf'))`) and never returned; the snapshot only has `hasPassword`.
  5. The 11th room creation within one hour by the same user → `rate_limited`; a banned user → `banned`.
- **Tests (write first):** SQL tests for 1–5 incl. the Gherkin "Free host cannot open a 50-player room"; settings vectors from BJ-112.
- **Definition of Done:** §14.7

### BJ-151 · `join_room` RPC: code, password (5 failures/10 min), capacity, nickname "#2" suffix, ban/kick/block checks, rejoin

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-150, BJ-232
- **Requirements:** FR-022, FR-002, FR-027, FR-092, NFR-SEC-4, NFR-SEC-5
- **Labels:** backend, security · **Track:** DB
- **Description:** As a player, I want to join a room by code, link or QR, so I can play with my friends (FR-022).
- **Acceptance criteria:**
  1. `join_room({ code, password? })` matches the code case-insensitively; unknown → `room_not_found`, closed → `room_closed`.
  2. Password room: missing → `password_required`, wrong → `wrong_password`; after 5 failures in 10 min for that user and room → `rate_limited`.
  3. A full room → `room_full` (payload carries `maxPlayers` for the gentle Pro note); a 50-player Pro-host room is joinable by free players.
  4. A duplicate nickname is shown with a suffix "#2", "#3"; kicked within 10 min → `kicked`; banned → `banned`; blocked by the host → `blocked`.
  5. A member rejoining within 5 min gets the same seat, score and answers; joins are rate-limited to 30 per hour per user (OQ-10).
- **Tests (write first):** SQL tests for every error code, the suffix rule, rejoin and the password rate limit.
- **Definition of Done:** §14.7

### BJ-152 · Host controls RPCs: update settings in lobby, kick (+10 min ban), transfer host, close room

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-151
- **Requirements:** FR-024
- **Labels:** backend · **Track:** DB
- **Description:** As a host, I want to change settings, kick, transfer host and close the room, so I stay in control (FR-024).
- **Acceptance criteria:**
  1. `update_room_settings` works only in LOBBY (`wrong_state`) and only for the host (`not_host`), with the same validation as `create_room`.
  2. `kick_player({ userId, ban })` removes the player; `ban: true` sets `kicked_until = now + 10 min`; kicking yourself → `cannot_kick_self`.
  3. `transfer_host` moves the crown to a present member (`not_member` otherwise).
  4. `close_room` sets CLOSED; every change broadcasts `state_changed` with `stateVersion + 1`.
- **Tests (write first):** SQL tests for each RPC including the non-host denial.
- **Definition of Done:** §14.7

### BJ-153 · Connection heartbeat, host migration after 30 s, reconnect within 5 min

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-151
- **Requirements:** FR-025, FR-027
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want the game to survive dropped connections and a leaving host, so a room never dies (FR-025, FR-027).
- **Acceptance criteria:**
  1. `heartbeat` (every 10 s while in a room) updates `last_seen_at`; it sends no realtime message (NFR-SCALE-1).
  2. If the host has not been seen for > 30 s, the longest-present connected player becomes host and `state_changed` is broadcast; at 29 s nothing changes.
  3. A player who returns within 5 min keeps score and answers; after 5 min they are marked left.
  4. The checks run inside `advance_room`/`heartbeat` and the minute sweep (BJ-319), so no always-on process is needed.
- **Tests (write first):** SQL time-travel tests at 29/31 s and 4:59/5:01 min.
- **Definition of Done:** §14.7

### BJ-154 · Late join (enter at next LETTER_REVEAL, 0 or lowest score)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-170
- **Requirements:** FR-026
- **Labels:** backend · **Track:** DB
- **Description:** As a latecomer, I want to join a game already running, so I don't have to wait for the next game (FR-026).
- **Acceptance criteria:**
  1. A player joining outside LOBBY is seated as waiting and enters at the next LETTER_REVEAL.
  2. Their starting score is 0, or the current lowest score when the host chose `lateJoinScore: 'lowest'`.
  3. They are not an eligible reviewer for the round in progress.
  4. Room capacity still applies (`room_full`).
- **Tests (write first):** SQL tests for both score options and reviewer eligibility.
- **Definition of Done:** §14.7

### BJ-155 · `get_room_snapshot` RPC + `bj.broadcast` helper (realtime.send) with state_version

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-150, BJ-113
- **Requirements:** §12.3, NFR-REL-2, NFR-REL-3
- **Labels:** backend, realtime · **Track:** DB
- **Description:** As a client, I want a full snapshot RPC and versioned broadcasts, so I can always recover the true room state (§12.3, NFR-REL-2).
- **Acceptance criteria:**
  1. `get_room_snapshot` returns the `RoomSnapshot` of `docs/API.md` incl. `serverNow`; non-members → `not_member`; never the password hash.
  2. `bj.broadcast(room, type, payload)` calls `realtime.send` on `room:<id>` with the envelope; captured messages validate against the protocol fixtures.
  3. Every mutating RPC accepts `expectedVersion`; a stale version returns the current snapshot without mutating.
  4. Repeating a request with the same idempotency key yields the same result and one broadcast.
- **Tests (write first):** SQL tests with the realtime shim counting messages; contract test against `packages/protocol`.
- **Definition of Done:** §14.7

### BJ-156 · Create room screen (all settings, free/Pro limits reflected)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-140, BJ-112
- **Requirements:** FR-020, FR-028, FR-124
- **Labels:** app · **Track:** APP
- **Description:** As a host, I want a create-room screen with every setting, so I can shape the game (FR-020).
- **Acceptance criteria:**
  1. Fields: max players, rounds, time preset, STOPP rule, letter pool toggles, categories (BJ-201), review timer, host override, chat mode, password; defaults from BJ-112.
  2. Free hosts see max players capped at 10 with the gentle note "Med Pro: upp till 50" (no modal); Pro hosts can pick up to 50.
  3. Client-side validation mirrors `validateSettings`; server error codes map to Swedish messages.
  4. The create button is in the lower half; every control has a screen-reader label.
- **Tests (write first):** Component tests for free and Pro states and every error mapping.
- **Definition of Done:** §14.7

### BJ-157 · Join screen: code, password, QR scan

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-140
- **Requirements:** FR-022
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want to join with a code, a QR scan or a password prompt, so joining is easy (FR-022).
- **Acceptance criteria:**
  1. The code input upper-cases and drops ambiguous characters (0/O/1/I/L); join is enabled at 6 characters.
  2. QR scan opens the camera; a denied permission falls back to manual entry.
  3. `password_required`/`wrong_password` show the password prompt; `room_full`, `room_not_found`, `room_closed`, `kicked`, `banned`, `rate_limited` show their error states.
  4. `room_joined` is tracked with source `code` or `qr`.
- **Tests (write first):** Component tests for every state; mocked camera permission.
- **Definition of Done:** §14.7

### BJ-158 · Lobby screen: players (virtualised), host crown, Pro badge, QR, share, Starta, host controls

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-157, BJ-159
- **Requirements:** FR-023, FR-024, FR-028, NFR-PERF-3
- **Labels:** app · **Track:** APP
- **Description:** As a player in the lobby, I want to see who is here and invite more, so we can start quickly (FR-023).
- **Acceptance criteria:**
  1. The player list is virtualised and stays smooth with 50 players; each row shows avatar, nickname, host crown and Pro badge (unless opted out).
  2. The settings summary, the room QR code (https link) and a share button (system share sheet) are shown.
  3. "Starta" is visible to the host only and enabled at ≥ 2 players.
  4. Host menu: edit settings, kick (with 10-min ban toggle), transfer host, close room.
- **Tests (write first):** Component tests with 2 and 50 players; host vs non-host.
- **Definition of Done:** §14.7

### BJ-159 · Realtime client: room channel, schema-validated events, version-gap snapshot, backoff reconnect, room store (Zustand)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-113, BJ-117
- **Requirements:** NFR-REL-2, NFR-PERF-1, NFR-SCALE-1, NFR-SEC-9
- **Labels:** app, realtime · **Track:** APP
- **Description:** As a player, I want the app to stay in sync with the server even on shaky 4G, so I never see a wrong state (NFR-REL-2).
- **Acceptance criteria:**
  1. The client subscribes to `room:<id>`; each inbound event is parsed with the protocol schema and invalid ones are dropped.
  2. `state_changed` with `stateVersion` ≤ the current one is ignored, other events below it are ignored; a gap triggers `get_room_snapshot` (rules in `docs/API.md` §4).
  3. Reconnect uses exponential backoff with jitter (1 s → max 30 s) and refetches the full snapshot.
  4. Countdowns are computed from server timestamps and a clock offset from `serverNow`; no timer-driven outbound messages exist.
  5. Room state lives in a Zustand store with pure reducers.
- **Tests (write first):** Store reducer tests; fake-channel tests for gap, stale, invalid and reconnect.
- **Definition of Done:** §14.7

### BJ-160 · Public rooms list and Snabbspel (behind feature flag)

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-234
- **Requirements:** FR-029, FR-005
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want to join a public room with strangers, so I can play when friends are busy (FR-029).
- **Acceptance criteria:**
  1. Behind the `public_rooms` flag (default off) until 60 days of healthy moderation data (D8).
  2. Only age-confirmed players can see or join public rooms; chat in public rooms is phrases-only.
  3. "Snabbspel" joins the fullest open public room with space, or creates one.
- **Tests (write first):** SQL tests for flag, age gate and matchmaking; component tests.
- **Definition of Done:** §14.7

### BJ-363 · The app sends the presence heartbeat

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-153, BJ-159
- **Requirements:** FR-025, FR-027, NFR-REL-2
- **Labels:** realtime, reliability · **Track:** APP
- **Description:** As a player, I want to stay in my room for the whole game, so a 20-minute game is not closed after five. The server (BJ-153) drops a member it has not heard from for `reconnectSeconds` (300) and moves the host role after `hostTimeoutSeconds` (30), and only `heartbeat` and `join_room` refresh `last_seen_at`. The app never called `heartbeat` (PROJECT_AUDIT_REPORT.md, finding APP-1; found by reading the code, not reproduced on devices).
- **Acceptance criteria:**
  1. While a room connection is open and the app is in the foreground, the client calls `heartbeat { roomId }` at once and then every 10 s (docs/API.md §3), whatever the state of the Broadcast channel.
  2. A `stateVersion` in the answer that is newer than the one the client holds fetches `get_room_snapshot`.
  3. `not_member`, `room_not_found`, `room_closed`, `kicked`, `banned` and `not_authenticated` end the connection as "gone"; any other failure is retried by the next beat.
  4. In the background the beat stops; back in the foreground the client beats at once and resyncs (OQ-76).
  5. Closing the connection cancels the timer; two beats never run at the same time.
- **Tests (write first):** Unit tests of `connectRoom` with injected timers; store tests through the fake Supabase client that assert the `heartbeat` RPC and its payload. Not covered here: a game on two real devices for longer than five minutes (BJ-303, BJ-335).
- **Definition of Done:** §14.7

---

## BJ-E04 · Round play

> Goal: a server-authoritative round: fair letter, fast inputs, STOPP with 3 s grace, no lost answers. Covers FR-030, FR-031, FR-032, FR-033, FR-034, FR-035, FR-090. Also NFR-PERF-1, NFR-PERF-3, NFR-SCALE-1, NFR-REL-1, NFR-REL-3, NFR-SEC-2, NFR-SEC-3, NFR-ACC-4, NFR-COMP-3.

### BJ-170 · `start_game` / `advance_room`: letter draw (crypto random), LETTER_REVEAL → ANSWERING → COLLECTING → VALIDATING, state_version, idempotent

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-155, BJ-116
- **Requirements:** §6.1, §6.3, §6.9, NFR-REL-3, NFR-SEC-2
- **Labels:** backend · **Track:** DB
- **Description:** As a host, I want the server to start the game and drive every phase, so no client can cheat or stall it (§6.9, NFR-SEC-2).
- **Acceptance criteria:**
  1. `start_game`: host only (`not_host`), LOBBY only (`wrong_state`), ≥ 2 players (`not_enough_players`).
  2. The letter is drawn with `gen_random_bytes` uniformly from the unused pool, no repeat until exhausted.
  3. ANSWERING sets `startedAt` and `deadlineAt = startedAt + preset (60/90/120/180 s)`; categories are snapshotted into the round.
  4. `advance_room` (any member) only transitions when `now() ≥ deadline` or all-done holds; otherwise it returns the current snapshot.
  5. COLLECTING → VALIDATING only after `deadline + 3 s`; concurrent calls produce exactly one transition (row lock) and one `stateVersion` increment.
- **Tests (write first):** SQL tests with time travel and concurrent calls; parity with `nextState` vectors.
- **Definition of Done:** §14.7

### BJ-171 · `press_stop` RPC respecting STOPP rule; deadline = now; broadcast stop_pressed

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-170
- **Requirements:** §6.3, FR-034
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want to press STOPP when the rule allows it, so everyone's time ends now (§6.3, FR-034).
- **Acceptance criteria:**
  1. `press_stop` only in ANSWERING (`wrong_state`).
  2. `all_filled` requires every category filled; `half_filled` requires ≥ ceil(n/2); `time_only` always → `stop_not_allowed`.
  3. On success the deadline becomes `now()`, state COLLECTING, `stoppedBy` set, and `stop_pressed { userId, nickname, graceUntil = now + 3 s }` is broadcast.
  4. A second press is an idempotent no-op; the server re-checks `filledCount` against the submitted answers.
- **Tests (write first):** SQL tests per rule and for double presses.
- **Definition of Done:** §14.7

### BJ-172 · `submit_answers` RPC: one request, idempotency key, deadline+3 s grace, normalisation, auto-invalid (wrong letter, profanity masked), answers hidden until COLLECTING ends

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-170, BJ-230
- **Requirements:** FR-033, FR-035, §6.4, NFR-REL-1, NFR-SEC-3, FR-090, NFR-SEC-2, NFR-SCALE-1
- **Labels:** backend, security · **Track:** DB
- **Description:** As a player, I want my answers accepted once, fairly and privately, so nobody can copy or lose them (FR-033).
- **Acceptance criteria:**
  1. `submit_answers({ answers, idempotencyKey })` is accepted until `deadline + 3 s`; later → `too_late`; a resubmit with the same key is a no-op.
  2. Each answer is sanitised (≤ 40 chars) and normalised; wrong letter → `auto_invalid_reason = 'wrong_letter'`; profanity → `'profanity'`, masked `****` for others.
  3. Other players' answers are unreadable until COLLECTING ends (`answers_hidden`, RLS).
  4. Players who never submit score 0 for the round and stay in the game.
  5. Non-members → `not_member`.
- **Tests (write first):** SQL tests: grace boundary at 2.9/3.1 s, idempotency, masking, hiding, non-submitters.
- **Definition of Done:** §14.7

### BJ-173 · Letter reveal screen (≤ 2 s, skippable, reduced motion)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-159
- **Requirements:** FR-030, NFR-ACC-4, §6.1
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a short, exciting letter reveal, so each round starts with a moment (FR-030).
- **Acceptance criteria:**
  1. The animation lasts ≤ 2 s and a tap skips it.
  2. With reduced motion there is no spin; a ≤ 300 ms fade is used.
  3. The letter is announced to screen readers ("Bokstaven är Ö").
- **Tests (write first):** Component tests for timing, skip and reduced motion.
- **Definition of Done:** §14.7

### BJ-174 · Answering screen: inputs, Nästa auto-advance, soft first-letter warning, countdown from server time, STOPP button per rule

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-173
- **Requirements:** FR-030, FR-031, NFR-COMP-3, NFR-PERF-3
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want fast inputs with a fair countdown, so I can type answers under pressure (FR-030, FR-031).
- **Acceptance criteria:**
  1. One input per category; "Nästa" on the keyboard moves to the next field.
  2. A soft inline warning shows when an answer does not start with the letter (uses `startsWithLetter`); it never blocks.
  3. The countdown bar is derived from the server start time, duration and clock offset.
  4. STOPP is enabled per the room's rule and hidden for `time_only`.
  5. Inputs cap at 40 characters and keep å/ä/ö during IME composition (no lost characters).
- **Tests (write first):** Component tests incl. composition events and each STOPP rule.
- **Definition of Done:** §14.7

### BJ-175 · Local answer persistence + submission retry with idempotency key

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-174
- **Requirements:** FR-032, NFR-REL-1
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want my typed answers saved and delivered even if the app crashes, so nothing is lost (FR-032, NFR-REL-1).
- **Acceptance criteria:**
  1. Every change is persisted locally, keyed by room and round.
  2. Gherkin §18: 5 answers typed, app killed and reopened before the deadline → the 5 answers are restored and submitted at round end.
  3. Submission retries with backoff and the same idempotency key until acknowledged, `too_late` or the round is closed.
  4. Local data for a round is cleared after acknowledgement.
- **Tests (write first):** Store tests with a fake storage and fake RPC (failures, retries, kill/restore).
- **Definition of Done:** §14.7

### BJ-176 · STOPP / grace overlay ("Alex tryckte STOPP!")

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-174
- **Requirements:** FR-034, NFR-PERF-1
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want to see who pressed STOPP and the grace countdown, so the moment is clear (FR-034).
- **Acceptance criteria:**
  1. On `stop_pressed` an overlay shows "{namn} tryckte STOPP!" (or "Tiden är ute!" on timeout) with a 3 s countdown to `graceUntil`.
  2. Inputs stay editable until `graceUntil`, then answers are submitted.
  3. The overlay is announced to screen readers and has no upsell.
- **Tests (write first):** Component tests with fake timers.
- **Definition of Done:** §14.7

### BJ-366 · Answers are not lost when the app leaves the foreground

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-175
- **Requirements:** FR-033, FR-035, NFR-REL-1
- **Labels:** round, reliability · **Track:** APP
- **Description:** As a player, I want my answers to count when a call, a notification or another tab takes me away at the end of a round, so I do not score zero for a round I played. The app sent the answers from one timer, armed only once it had seen the grace period begin; a phone stops timers in the background, so on return the round was in validation and `submit_answers` answered `too_late` (PROJECT_AUDIT_REPORT.md, finding APP-2; found by reading the code, not reproduced on devices).
- **Acceptance criteria:**
  1. In the grace period, an app that is in the background sends the answers at once instead of waiting for the timer.
  2. While answering, a phone app that goes to the background sends a sheet with at least one answer at once. The server takes one submission per round, so the sheet is locked, and a banner tells the returning player why. An empty sheet is not sent and stays open (OQ-79).
  3. On the web, a hidden tab does not send while answering; it sends at once when the round ends (the connection stays open there).
  4. iOS "inactive" (a banner, the control centre) does not send.
  5. The timer is armed from the round deadline while answering too, so the answers are sent before the grace ends even when the client never saw the round end.
- **Tests (write first):** Component tests of the round screen with a faked `AppState`, `Platform` and timers. Not covered here: leaving the room screen with the back button during a round, the silent `too_late` (finding APP-3), server-side updates until the grace end (audit A6), and real devices (BJ-303, BJ-335).
- **Definition of Done:** §14.7

### BJ-451 · "Nästa fält" button next to STOPP / Klar jumps to the next empty field

- **Type:** Story · **Priority:** Medium · **Phase:** 1.1 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-171
- **Requirements:** FR-031
- **Labels:** app · **Track:** APP
- **Description:** As a player in a race, I want a button next to STOPP / Klar that takes me to the next field I have not filled in, so I lose no time scrolling (owner request 2026-12-12). The owner asked to build it now, before the freeze ends (2026-12-12).
- **Acceptance criteria:**
  1. During a round a "Nästa fält" button sits next to STOPP (rooms) or Klar (solo, daily); it focuses the next empty answer field after the current one, wrapping to the first empty one; focusing the field brings it into view with the keyboard.
  2. When every field is filled the button is disabled (KLAR stays the main action); it never submits or stops the round.
  3. Works in rooms, solo and timed modes; label in sv/en/ro; screen-reader label and ≥ 48 dp target (NFR-ACC).
- **Tests (write first):** next-empty-field helper (wrap, all filled), round screen focuses and scrolls on press, disabled state.
- **Definition of Done:** §14.7

---

## BJ-E05 · Validation

> Goal: fast, fair peer review: grouped answers, Känt ord, majority reports, host override. Covers FR-040, FR-041, FR-042, FR-043, FR-052. Also NFR-PERF-3, NFR-SCALE-1, NFR-REL-3, NFR-ACC-2.

### BJ-180 · `get_review` RPC: grouped answers per category, ×N, known-word badge from dictionary table

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-172, BJ-211
- **Requirements:** FR-040, §6.6
- **Labels:** backend · **Track:** DB
- **Description:** As a reviewer, I want each category's answers grouped with helpful hints, so review is fast (FR-040).
- **Acceptance criteria:**
  1. `get_review({ categoryIndex })` works only from VALIDATING (`answers_hidden` before).
  2. It returns non-empty answers grouped by `isSameAnswer` with "×N" counts and author avatars.
  3. Answers found in the category's dictionary carry `known: true` ("✓ Känt ord"); they stay reportable.
  4. Auto-invalid answers are returned struck through with their reason and `reportable: false`; profanity stays masked.
- **Tests (write first):** SQL tests for grouping, known flag, hiding and masking.
- **Definition of Done:** §14.7

### BJ-181 · `submit_reviews` RPC (one request per category screen, self-report rejected) + review_progress counts + auto-advance when all done / timer

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-180
- **Requirements:** FR-041, §6.6, NFR-SCALE-1, NFR-REL-3
- **Labels:** backend · **Track:** DB
- **Description:** As a reviewer, I want to send my reports for a category in one tap, so the game keeps moving (FR-041).
- **Acceptance criteria:**
  1. `submit_reviews({ categoryIndex, reportedUserIds })`: one request per player per category; repeats are idempotent; own answer is ignored.
  2. Reporting a non-reportable (auto-invalid) answer is ignored; after the category closed → `too_late`.
  3. Each "Klar" broadcasts `review_progress { doneCount, eligible }` (counts only).
  4. The category closes when all eligible reviewers are done or the review timer (10/20/30 s) expires; with "Värden går vidare" only the host advances (`not_host`).
- **Tests (write first):** SQL tests incl. message counting with the realtime shim.
- **Definition of Done:** §14.7

### BJ-182 · Finalise category/round: validity + scoring server-side, totals, ROUND_RESULTS/GAME_OVER

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-181
- **Requirements:** FR-052, §6.7, §6.8
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want validity and points decided by the server, so results are trustworthy (FR-052).
- **Acceptance criteria:**
  1. When a category closes, `bj.decide_validity` sets `is_valid` per answer and stores the report count for the outcome flash.
  2. After the last category, `bj.score_category` assigns 10/5/0 (15 with "Ensam kvar") and updates `score_total`.
  3. ROUND_RESULTS is broadcast once with the results; after the last round GAME_OVER with shared placements.
  4. Results match the `scoring.json` vectors for the same inputs.
- **Tests (write first):** SQL tests incl. the Gherkin "Majority report invalidates an answer".
- **Definition of Done:** §14.7

### BJ-183 · Validation screen: per category, grouped answers, Känt ord, Rapportera toggles, Klar, timer, done counter, outcome flash

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-176
- **Requirements:** FR-040, FR-041, FR-042, NFR-ACC-2, NFR-PERF-3
- **Labels:** app · **Track:** APP
- **Description:** As a reviewer, I want a clear review screen per category, so I can judge answers in 20 s (FR-040).
- **Acceptance criteria:**
  1. Header "Stad 1/8"; grouped answers with "×N", avatars and the "✓ Känt ord" badge.
  2. A "Rapportera" toggle per answer, absent on own and auto-invalid answers.
  3. "Klar" button, review timer and "3/7 klara" counter.
  4. After each category the outcome flashes (giltig / ogiltig with report count) using icon + text, not colour alone.
  5. The list is virtualised for 50 players; reports are sent in one request.
- **Tests (write first):** Component tests for every state; a11y queries.
- **Definition of Done:** §14.7

### BJ-184 · Host override per answer (setting, shown as "Värden godkände")

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** FR-043
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a host, I want to override a disputed answer, so house rules win (FR-043).
- **Acceptance criteria:**
  1. Setting `hostOverride` (default off); `host_override` without it → `override_disabled`; non-host → `not_host`; only in VALIDATING.
  2. The override beats reports in `decide_validity`.
  3. Results show "Värden godkände" / "Värden underkände".
- **Tests (write first):** SQL tests and component tests.
- **Definition of Done:** §14.7

---

## BJ-E06 · Results

> Goal: clear round and game results, a podium and instant rematch. Covers FR-050, FR-051.

### BJ-190 · Round results screen: round points, totals, ▲▼ rank change, per-category detail

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-183
- **Requirements:** FR-050
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want round results with movement, so I see how I'm doing (FR-050).
- **Acceptance criteria:**
  1. Each player's round points, total and rank change (▲/▼/–) versus the previous round.
  2. Tapping a player shows per-category answers, validity and points.
  3. Virtualised list for 50 players; emoji reactions available; no upsell.
- **Tests (write first):** Component tests with fixtures.
- **Definition of Done:** §14.7

### BJ-191 · Game-over screen: podium, leaderboard, Spela igen, Lämna, share

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-190
- **Requirements:** FR-051, §6.8
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a satisfying game-over screen, so the game ends on a high (FR-051).
- **Acceptance criteria:**
  1. Podium for the top 3 (ties share a step), full leaderboard and round-by-round detail.
  2. "Spela igen" (host triggers rematch; others see "Väntar på värden") and "Lämna".
  3. A share button opens the share card (BJ-217).
  4. No purchase prompt or store navigation from this screen (test asserts it).
- **Tests (write first):** Component tests incl. tie podium and the no-upsell guard.
- **Definition of Done:** §14.7

### BJ-192 · `rematch` RPC: reset scores, keep players and settings

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** §6.8
- **Labels:** backend · **Track:** DB
- **Description:** As a host, I want "Spela igen" to keep everyone together, so a new game starts instantly (§6.8).
- **Acceptance criteria:**
  1. `rematch` from GAME_OVER only (`wrong_state`) and host only (`not_host`).
  2. Room, players and settings are kept; scores reset to 0 and the used-letter list resets.
  3. State becomes LOBBY with `stateVersion + 1` and one broadcast.
- **Tests (write first):** SQL tests.
- **Definition of Done:** §14.7

---

## BJ-E07 · Categories and packs (paid custom categories)

> Goal: the built-in library plus the paid headline features: custom categories, saved sets and packs, all enforced server-side. Covers FR-060, FR-061, FR-062, FR-063, FR-064, FR-090, FR-121, FR-123, FR-124. Also LEG-3.

### BJ-200 · Built-in Swedish category library ≥ 120 in themes (data, sv + en names, dictionary type)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** FR-060, §10.2
- **Labels:** content · **Track:** CONTENT
- **Description:** As a host, I want a rich built-in Swedish category library, so I can start a game without typing (FR-060).
- **Acceptance criteria:**
  1. ≥ 120 categories across the §10.2 themes (Klassiker, Sverige, Mat & dryck, Kultur, Sport, Vardag, Natur, Kul & kluriga); Skola marked v2.
  2. Each entry has id, sv name, en name, theme and dictionary type (or null).
  3. Names are 2–30 characters, unique case-insensitively and pass the profanity filter.
  4. The data is schema-validated and exported for app and server.
- **Tests (write first):** Content tests: count, uniqueness, lengths, filter, schema.
- **Definition of Done:** §14.7

### BJ-201 · Category picker: themes, search, Slumpa, selected list 3–15

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-156, BJ-200
- **Requirements:** FR-060
- **Labels:** app · **Track:** APP
- **Description:** As a host, I want to pick categories by theme, search or "Slumpa", so setup is fast (FR-060).
- **Acceptance criteria:**
  1. Theme tabs, a search that uses `normalize` (å/ä/ö kept distinct), and "Slumpa" that picks a random set of the current size (default 8).
  2. The selected list allows 3–15 categories; confirm is disabled outside that range.
  3. Entry points for custom categories (BJ-202) and saved sets (BJ-204).
  4. Virtualised list; every item has a screen-reader label with its selection state.
- **Tests (write first):** Component tests for search, Slumpa, limits.
- **Definition of Done:** §14.7

### BJ-202 · Custom categories: free ≤ 3 per room, Pro unlimited, 2–30 chars, unique, profanity filtered; enforced server-side

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-150, BJ-230
- **Requirements:** FR-061, §6.2, FR-123, FR-090, FR-124, LEG-3
- **Labels:** backend, app, pro · **Track:** DB+APP
- **Description:** As a host, I want to add my own categories ("Saker man säger till en katt"), so the game fits my group; free hosts get 3 custom categories per room, Pro hosts unlimited (headline Pro feature).
- **Acceptance criteria:**
  1. A custom category name is sanitised and must be 2–30 characters, pass the sv+en profanity filter (`profanity`) and be unique in the room case-insensitively, including against library names (`invalid_settings`).
  2. Free host: `create_room`/`update_room_settings` with ≤ 3 custom categories succeeds; a 4th → `custom_category_limit` (detail `{ limit: 3 }`).
  3. Pro host (`has_pro(host)` true in `entitlements`): any number of custom categories is accepted, still within the 3–15 total per room (16 → `invalid_settings`).
  4. The limit uses the server-side entitlement at call time; a forged client claim has no effect; after a host transfer to a free player, existing categories stay for this game but further edits obey the free limit (OQ-19).
  5. The picker shows "2/3 egna" for free hosts and, on the 4th, the gentle note "Med Pro: obegränsat antal egna kategorier" (no modal, never during play); `limit_hit` is tracked.
  6. Custom categories have no dictionary (no "Känt ord") and live only in room settings (deleted with the room after 24 h).
- **Tests (write first):** SQL tests for free 3/4, Pro 15/16, forged flag, profanity, duplicates; component tests for the counter and note.
- **Definition of Done:** §14.7

### BJ-203 · Saved category sets (Pro): CRUD RPCs, ≤ 50 per user, RLS owner-only

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-260
- **Requirements:** FR-062, FR-121, FR-123
- **Labels:** backend, pro · **Track:** DB
- **Description:** As a Pro host, I want to save my favourite category sets on the server, so I can reuse them in any room on any device (FR-062).
- **Acceptance criteria:**
  1. `category_sets (id, owner_id, name, categories, created_at, updated_at)`; RLS: owner-only select; writes only through RPCs.
  2. `save_category_set({ id?, name, categories })` creates or updates; without Pro → `pro_required`; `list_category_sets` and `delete_category_set` always work for the owner (sets kept read-only if Pro is refunded, OQ-18).
  3. Name 2–30 chars, profanity-filtered, unique per owner case-insensitively; 3–15 categories, each a library id or a custom name valid per BJ-202 (`invalid_settings`).
  4. The 51st set → `set_limit` (detail `{ limit: 50 }`); updating an existing set never counts toward the limit.
  5. Another user's set id behaves like a missing id (no data leak); sets are included in export and deletion (FR-111/112).
- **Tests (write first):** SQL tests for Pro/non-Pro, 50/51, RLS denial, validation, export/delete inclusion.
- **Definition of Done:** §14.7

### BJ-204 · Saved sets UI: save current, name, edit, reuse

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-201, BJ-203
- **Requirements:** FR-062, FR-121, FR-124
- **Labels:** app, pro · **Track:** APP
- **Description:** As a Pro host, I want to save, name, edit, duplicate and reuse category sets from the picker, so my group's favourites are one tap away (FR-062).
- **Acceptance criteria:**
  1. "Spara som set" saves the current selection after a name prompt; free hosts see a locked entry with the gentle Pro note (no modal).
  2. "Mina set" lists name, category count and last edited, with a counter "12/50"; virtualised.
  3. Tap loads a set into the room (confirm if the current selection has unsaved changes); edit renames or changes categories; "Duplicera" saves "Kopia av …"; delete asks for confirmation.
  4. `set_limit` shows "Du har 50 set. Ta bort ett för att spara ett nytt."; `pro_required` and `profanity` map to friendly copy.
  5. Every action has a screen-reader label; offline shows a retry state.
- **Tests (write first):** Component tests with a mocked RPC layer for every action and error.
- **Definition of Done:** §14.7

### BJ-205 · Category packs: pack catalogue data, entitlement gating (server and client)

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-260
- **Requirements:** FR-063, FR-123, §8.3
- **Labels:** content, pro · **Track:** CONTENT+DB+APP
- **Description:** As a player, I want themed Swedish category packs I can buy, so I get fresh content like Melodifestivalen (FR-063).
- **Acceptance criteria:**
  1. Pack catalogue data: id, sv/en name, store product id, ≥ 8 categories each with a dictionary type; packs Melodifestivalen, Sport i Sverige, Svensk mat & fika, Landskap & kommuner, Film & TV, Jul & midsommar.
  2. Server: `has_pack(uid, packId)` is true for that pack's entitlement or for `all_packs` ("Alla paket", which also covers packs added later).
  3. `create_room`/`update_room_settings` using a pack's categories without the host owning it → `pack_required`; other players need no pack.
  4. Pro alone does not unlock paid packs (§8.2); the store shows each locked pack with its store price.
  5. Pack dictionaries ship in the app bundle within the 6 MB dictionary budget.
- **Tests (write first):** SQL tests for single pack, Alla paket and missing entitlement; content schema tests; component tests for locked/unlocked.
- **Definition of Done:** §14.7

### BJ-206 · Seasonal event sets free in season (Europe/Stockholm dates), permanent for Pro

- **Type:** Story · **Priority:** Low · **Phase:** v1.1 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-205
- **Requirements:** FR-064, FR-121
- **Labels:** content · **Track:** CONTENT+APP
- **Description:** As a player, I want seasonal sets free during the season, so the app feels alive (FR-064).
- **Acceptance criteria:**
  1. Windows in Europe/Stockholm: Melodifestivalen 1 Feb–31 Mar, Midsommar 1–30 Jun, Jul 1–31 Dec (OQ-24).
  2. `seasonal_available(set, now, uid)` is true inside the window or for Pro (permanently, FR-121).
  3. Boundary tests at 23:59/00:00 Stockholm time incl. DST changes.
  4. Seasonal skins reuse the tokens with extra ornaments; Melodifestivalen has no folk ornaments.
- **Tests (write first):** SQL/TS boundary tests; component snapshot of skins.
- **Definition of Done:** §14.7

---

## BJ-E08 · Solo modes and sharing

> Goal: daily challenge, streaks, solo practice and spoiler-free sharing, backed by licensed dictionaries. Covers FR-070, FR-071, FR-072, FR-073, FR-074, FR-075, FR-076, FR-077. Also NFR-PERF-5, NFR-REL-7, NFR-SEC-2, LEG-5, CNT-1, CNT-2, CNT-3, CNT-4, CNT-5.

### BJ-210 · Dictionary content pipeline (`pipeline/`): reproducible build, versioned compressed bundles, source/licence/date/count metadata, profanity filter, ≤ 6 MB

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-121, BJ-230
- **Requirements:** CNT-2, CNT-4, CNT-5, NFR-PERF-5, LEG-5
- **Labels:** content, pipeline · **Track:** CONTENT
- **Description:** As the content owner, I want a reproducible dictionary pipeline, so "Känt ord" and the daily challenge rest on licensed data (CNT-1).
- **Acceptance criteria:**
  1. `pipeline/` builds per-language, per-type bundles (cities, countries, animals, plants, first names, professions, objects, artists, films, teams) as versioned, compressed JSON; same input → byte-identical output.
  2. MVP inputs are curated CC0 seed lists in the repo (OQ-4); the Wikidata step runs only via a manual GitHub Actions workflow.
  3. Every bundle records source, licence, retrieval date and item count (feeds BJ-121).
  4. The profanity/sensitive-term filter removes blocked entries before output (CNT-5).
  5. The build fails if all dictionaries exceed 6 MB compressed.
- **Tests (write first):** Pipeline unit tests (determinism, filter, metadata, size budget) on fixture inputs.
- **Definition of Done:** §14.7

### BJ-211 · Dictionary lookup in app + loaded into Postgres (`dictionary_entries`)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-210
- **Requirements:** CNT-2
- **Labels:** content, backend · **Track:** CONTENT+DB
- **Description:** As a reviewer, I want "Känt ord" to work the same in the app and on the server, so badges and daily scores agree (CNT-2).
- **Acceptance criteria:**
  1. The app loads bundled dictionaries lazily (no runtime download) and exposes `isKnownWord(type, answer)` using `normalize`.
  2. A seed script loads the same bundles into `dictionary_entries (lang, type, normalized)` with an index.
  3. A parity test checks 1 000 sampled answers give the same result in TS and SQL.
- **Tests (write first):** Unit tests, SQL tests, parity test.
- **Definition of Done:** §14.7

### BJ-212 · Daily challenge server: daily generation (pg_cron), one attempt, rarity scoring 10/7/4, final at day end

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-211
- **Requirements:** FR-070, FR-071, NFR-REL-7, NFR-SEC-2
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want one shared daily challenge for all of Sweden, so I can compare myself with everyone (FR-070, FR-071).
- **Acceptance criteria:**
  1. A pg_cron job creates the challenge for each Europe/Stockholm day (letter + 8 dictionary-backed categories); re-running is a no-op; the job also keeps the free project active (NFR-REL-7, restore runbook in `docs/RUNBOOK.md`).
  2. `submit_daily` allows one attempt per user and day (`already_played`); a stale date → `wrong_day`.
  3. An answer is valid iff it is in the category dictionary.
  4. Rarity: 10 if < 5 % of players gave it, 7 if 5–20 %, 4 if > 20 % (exactly 5 % and 20 % → 7); results recalc as more people play and are frozen at day end.
  5. Day boundaries are tested at 23:59/00:00 Stockholm incl. DST.
- **Tests (write first):** SQL tests with time travel and fixture dictionaries.
- **Definition of Done:** §14.7

### BJ-213 · Daily challenge UI: play, submit, results

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-212
- **Requirements:** FR-070, FR-071
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want to play today's challenge and see my result, so I have a daily habit (FR-070).
- **Acceptance criteria:**
  1. Shows today's letter and 8 categories with a 90 s timer (OQ-11); answers are persisted locally like rounds.
  2. After submit the result shows per-answer validity and rarity points, marked "Preliminärt – slutligt vid midnatt".
  3. Opening it again the same day shows the result, not a new attempt.
  4. `daily_started`/`daily_completed` tracked (if consented); share card available.
- **Tests (write first):** Component tests for play, result and already-played states.
- **Definition of Done:** §14.7

### BJ-214 · Daily leaderboard: top 100, own rank, friends (opt-in)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-212
- **Requirements:** FR-072
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want a daily leaderboard, so I see how I rank nationally and among friends (FR-072).
- **Acceptance criteria:**
  1. `get_daily_leaderboard` returns the top 100 for the date and my own rank even outside it.
  2. Friends = players I shared a room with in the last 30 days, only when both have opted in; pairs are kept 30 days (OQ-27).
  3. Rows show nickname and avatar only.
- **Tests (write first):** SQL tests for ranking ties, own rank and friends opt-in; component tests.
- **Definition of Done:** §14.7

### BJ-215 · Streak counter

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-212
- **Requirements:** FR-073
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want a streak counter, so I'm motivated to come back (FR-073).
- **Acceptance criteria:**
  1. The streak counts consecutive Europe/Stockholm days with a daily submission; a missed day resets it to 0.
  2. Computed server-side and shown on home, daily results and profile.
  3. The streak is part of the share text and is removed by "Radera mina data".
- **Tests (write first):** SQL tests across day boundaries and DST.
- **Definition of Done:** §14.7

### BJ-216 · Öva själv: offline solo practice scored by dictionary

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-211, BJ-174
- **Requirements:** FR-074
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want to practise alone offline, so I can play anywhere (FR-074).
- **Acceptance criteria:**
  1. Pick 3–15 dictionary-backed categories and a time preset; a random letter from the default pool.
  2. Works fully offline (no network call during play).
  3. Scoring by dictionary only: 10 per known answer, 0 otherwise (OQ-12).
- **Tests (write first):** Component tests with network disabled; scoring unit tests.
- **Definition of Done:** §14.7

### BJ-217 · Share card: emoji text + image via share sheet, no answers revealed

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-191
- **Requirements:** FR-075
- **Labels:** app · **Track:** CORE+APP
- **Description:** As a player, I want to share my result without spoilers, so friends get curious (FR-075).
- **Acceptance criteria:**
  1. `buildShareText` in game-core yields e.g. "Bokstavsjakt 1 dec · Ö · 62 p 🟩🟩🟨⬜…" (🟩 = 10/15 p, 🟨 = 4–7 p or shared, ⬜ = 0).
  2. Text and image never contain answers or nicknames (test asserts it).
  3. An image card is rendered and shared through the system share sheet; text fallback when image sharing fails.
  4. Dates are formatted sv-SE in Europe/Stockholm.
- **Tests (write first):** Unit tests for the text builder; component test for share flow.
- **Definition of Done:** §14.7

### BJ-218 · Bots with difficulty levels

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-216
- **Requirements:** FR-076
- **Labels:** app · **Track:** APP
- **Description:** As a solo player, I want computer opponents at several difficulty levels, so I can play a full game alone (FR-076).
- **Acceptance criteria:**
  1. Bots answer from the dictionaries; easy/medium/hard change hit rate and rarity.
  2. Bots run locally and never use runtime AI/LLM calls (NFR-COST-3).
  3. A solo game against 1–5 bots uses the normal validation and scoring rules (bots never report).
- **Tests (write first):** Unit tests with seeded RNG.
- **Definition of Done:** §14.7

### BJ-219 · Pass-and-play

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-216
- **Requirements:** FR-077
- **Labels:** app · **Track:** APP
- **Description:** As a family, I want pass-and-play on one device, so we can play without several phones (FR-077).
- **Acceptance criteria:**
  1. 2–8 players take turns on one device with a hand-over screen hiding previous answers.
  2. Validation and scoring use the same game-core rules.
  3. Works fully offline; no answers are sent to the server.
- **Tests (write first):** Component tests for turn hand-over and scoring.
- **Definition of Done:** §14.7

---

## BJ-E09 · Social

> Goal: safe social play: chat modes, quick phrases, reactions. Covers FR-080, FR-081, FR-082, FR-083, FR-084, FR-092. Also NFR-SEC-5, LEG-3.

### BJ-220 · Chat modes (Av / Snabbfraser / Fritext) + ≥ 20 quick phrases data

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-152
- **Requirements:** FR-080, FR-081
- **Labels:** backend, content · **Track:** CONTENT+DB
- **Description:** As a host, I want to choose how players can chat, so the room fits my group (FR-080, FR-081).
- **Acceptance criteria:**
  1. Room setting `chatMode`: `off` (Av), `phrases` (Snabbfraser, default), `free` (Fritext).
  2. `free` is accepted only when every player has `age_confirmed`; when an unconfirmed player joins, the room drops to `phrases` and broadcasts the change (OQ-15).
  3. ≥ 20 Swedish quick phrases (with English) are data with stable ids, e.g. "Snyggt!", "Det där räknas inte 😅", "En runda till?".
  4. Free text is also off when the `free_text_chat` flag is off (BJ-331).
- **Tests (write first):** SQL tests for the mode rules; content test for ≥ 20 phrases.
- **Definition of Done:** §14.7

### BJ-221 · `send_chat` RPC: ephemeral broadcast, 120 chars, filter, 1 msg / 2 s, not during answering, age gate, global mute

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-220, BJ-233
- **Requirements:** FR-080, FR-082, FR-083, NFR-SEC-5, LEG-3
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want to chat safely between rounds, so the room feels social without risk (FR-082, FR-083).
- **Acceptance criteria:**
  1. `send_chat` with mode `off` → `chat_off`; text in `phrases` mode → `phrases_only`; during ANSWERING → `wrong_state`.
  2. Free text ≤ 120 characters (`invalid_payload`), profanity masked `****`.
  3. More than 1 message per 2 s → `rate_limited`; globally muted user → `chat_muted`; free text from a profile without `age_confirmed` → `phrases_only`.
  4. Messages are broadcast only: a test asserts no table row is written.
- **Tests (write first):** SQL tests for each code and the no-storage guarantee.
- **Definition of Done:** §14.7

### BJ-222 · Chat panel + emoji reactions UI, mute hides

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-221, BJ-158
- **Requirements:** FR-081, FR-082, FR-092
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a chat panel and emoji reactions, so I can cheer and tease (FR-081, FR-082).
- **Acceptance criteria:**
  1. Chat panel in the lobby and between rounds, hidden during answering; quick-phrase picker; 120-char counter for free text.
  2. Emoji reactions on the results screen (`send_reaction`).
  3. Messages from muted or blocked users are hidden for me.
  4. Long-press a message → report dialog with that message as snapshot.
- **Tests (write first):** Component tests for modes, mute filtering and report entry.
- **Definition of Done:** §14.7

### BJ-223 · Friends list with invite notifications

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-214, BJ-232
- **Requirements:** FR-084
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want a friends list with invites, so I can gather my group fast (FR-084).
- **Acceptance criteria:**
  1. Add friends from recent co-players; accept/decline requests; remove.
  2. Invite a friend to my room; respects blocks.
  3. Friend data is removed by "Radera mina data" and included in the export.
- **Tests (write first):** SQL and component tests.
- **Definition of Done:** §14.7

---

## BJ-E10 · Moderation and safety

> Goal: store-compliant UGC safety: filter, report, block/mute, auto-mute, admin review, contact. Covers FR-090, FR-091, FR-092, FR-093, FR-094, FR-095. Also NFR-SEC-5, LEG-3, CNT-5.

### BJ-230 · Profanity filter (sv + en term lists as data, core matcher incl. leetspeak, mask `****`) in TS and SQL

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-105
- **Requirements:** FR-090, CNT-5, LEG-3
- **Labels:** core, moderation · **Track:** CORE+CONTENT+DB
- **Description:** As the safety system, I want one sv+en profanity filter in TS and SQL, so nicknames, categories, chat and answers are filtered consistently (FR-090).
- **Acceptance criteria:**
  1. Term lists `packages/content/profanity/{sv,en}.json` are data (compact, OQ-8) with an allow-list.
  2. The matcher normalises case, diacritics (except å/ä/ö), repeated letters and leetspeak (0→o, 1→i, 3→e, 4→a, 5→s, @→a).
  3. Allow-list vectors prevent false positives on Swedish words and places, e.g. "Fittja" (a Stockholm suburb) and "slutet" (Swedish "the end").
  4. `mask` replaces a blocked term with `****`; SQL `bj.is_profane`/`bj.mask_profanity` pass the same vectors.
  5. Applied to all four inputs: nicknames, custom categories, chat, answers.
- **Tests (write first):** `test-vectors/profanity.json` run in TS and SQL.
- **Definition of Done:** §14.7

### BJ-231 · Report player RPC (reason, snapshot, room, time) + rate limit 20/day + report dialog

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-151
- **Requirements:** FR-091, NFR-SEC-5, LEG-3
- **Labels:** backend, app, moderation · **Track:** DB+APP
- **Description:** As a player, I want to report someone with a reason, so abuse can be acted on (FR-091).
- **Acceptance criteria:**
  1. `report_player({ targetId, roomId?, reason, snapshot? })` with reason `nickname`, `chat`, `answers`, `behaviour` or `other`; stores snapshot (≤ 2 KB), room id, time, reporter and target.
  2. Reporting yourself → `invalid_payload`; the 21st report within 24 h → `rate_limited`.
  3. A report dialog is reachable from lobby rows, chat messages and results; `report_sent` tracked.
  4. Snapshots are kept 90 days (BJ-310).
- **Tests (write first):** SQL tests; component tests for the dialog.
- **Definition of Done:** §14.7

### BJ-232 · Block / mute: blocks table + RPCs, blocked cannot join my rooms, chat hidden

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-115
- **Requirements:** FR-092, LEG-3
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want to mute or block someone, so I don't have to see them (FR-092).
- **Acceptance criteria:**
  1. `set_block({ userId, kind: 'mute' | 'block' | null })`; `list_blocks` returns my rows only (RLS).
  2. A blocked user joining a room I host → `blocked`.
  3. Muted and blocked users' chat is hidden for me.
  4. The blocked list is visible in Settings with unblock.
- **Tests (write first):** SQL tests incl. join denial; component tests.
- **Definition of Done:** §14.7

### BJ-233 · Auto chat-mute 24 h at ≥ 3 distinct reporters in 24 h

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-231
- **Requirements:** FR-093
- **Labels:** backend · **Track:** DB
- **Description:** As the safety system, I want to mute a reported user automatically, so abuse stops before a human reviews it (FR-093).
- **Acceptance criteria:**
  1. ≥ 3 distinct reporters within 24 h → `chat_muted_until = now + 24 h` and the reports flagged pending review.
  2. 3 reports from the same reporter, or 2 distinct reporters, do not trigger it.
  3. An admin can lift the mute (BJ-234).
- **Tests (write first):** SQL time-travel tests.
- **Definition of Done:** §14.7

### BJ-234 · Admin review: SQL views + `admin_ban_user` + runbook

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-231
- **Requirements:** FR-094, LEG-3
- **Labels:** backend, docs · **Track:** DB+DOCS
- **Description:** As the Director, I want a simple way to review reports and ban users, so the app meets store UGC rules (FR-094).
- **Acceptance criteria:**
  1. SQL views `admin_open_reports` and `admin_user_history` readable by `service_role` only (denied to `anon`/`authenticated`).
  2. `admin_ban_user(uid, until, reason)` sets `banned_until` and logs; banned users get `banned` on create/join.
  3. `admin_resolve_report(id, status)` closes a report and can lift an auto-mute.
  4. `docs/RUNBOOK-moderation.md` explains the steps in the Supabase SQL editor.
- **Tests (write first):** SQL tests for role denial and ban effects.
- **Definition of Done:** §14.7

### BJ-235 · Contact and support e-mail in app and listing

- **Type:** Task · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** IN-PROGRESS (address info@nytta-ai.se in app config, app and site; the Play Console entry is left for the Director)
- **Assignee:** Claude Code (build) + Director (approval/console steps)
- **Depends on:** BJ-253
- **Requirements:** FR-095, LEG-3
- **Labels:** app · **Track:** APP+DIRECTOR
- **Description:** Task: publish a contact and support e-mail in the app and store listing, as store UGC policies require (FR-095).
- **Acceptance criteria:**
  1. The Director provides the support address; it lives in one config value.
  2. Shown in "Om appen", Settings and the GitHub Pages site, with a `mailto:` link.
  3. The same address is entered in the Play Console listing (Director).
- **Tests (write first):** Component test that the address renders from config.
- **Definition of Done:** §14.7

---

## BJ-E11 · Notifications

> Goal: opt-in daily reminders at $0. Covers FR-100, FR-101.

### BJ-240 · Daily reminder (user time, default 18:00) + streak-ends-tonight, opt-in local notifications

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-215
- **Requirements:** FR-100
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want an optional daily reminder, so I keep my streak (FR-100).
- **Acceptance criteria:**
  1. Opt-in only; the OS notification permission is requested only when the player turns it on.
  2. A local notification at the chosen time (default 18:00) daily; skipped when today's challenge is done.
  3. "Din svit tar slut i kväll" at 21:00 only if the streak is ≥ 1 and today is not played.
  4. No push token is stored (OQ-2, ADR-0005); turning it off cancels all scheduled notifications.
- **Tests (write first):** Unit tests with a mocked notifications module.
- **Definition of Done:** §14.7

### BJ-241 · Room invite push from a friend

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-223
- **Requirements:** FR-101
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want a push when a friend invites me, so I can join quickly (FR-101).
- **Acceptance criteria:**
  1. Opt-in; push token stored only after opt-in and deleted with the account.
  2. Respects blocks; at most 1 invite push per friend per 10 min.
  3. No push token is stored for players who never opt in (NFR-PRIV-1).
- **Tests (write first):** SQL and app tests with a mocked push sender.
- **Definition of Done:** §14.7

### BJ-452 · Reminder before a seasonal category disappears (local notification)

- **Type:** Story · **Priority:** Low · **Phase:** 1.1 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-240, BJ-357
- **Requirements:** FR-100
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a reminder the day before a seasonal category ends, so I can play it before it is gone (owner request 2026-12-12). The owner asked to build it now, before the freeze ends (2026-12-12).
- **Acceptance criteria:**
  1. Opt-in, under the same Settings reminders as BJ-240; one local notification at the reminder time on the last day of an open season of the player's game country, at most one per season; none for Pro, who keep every season (FR-121).
  2. Season end dates come from the season data the app already has; no push token, no server (ADR-0005).
  3. Turning reminders off cancels it; sv/en/ro text names the season.
- **Tests (write first):** planner adds the season-end reminder only inside the window, once, and not when reminders are off.
- **Definition of Done:** §14.7

### BJ-453 · Evening reminder to play with a friend (local notification)

- **Type:** Story · **Priority:** Low · **Phase:** 1.1 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-240, BJ-223
- **Requirements:** FR-100
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want an optional evening nudge to start a game with a friend, so I come back with people I know (owner request 2026-12-12). The owner asked to build it now, before the freeze ends (2026-12-12).
- **Acceptance criteria:**
  1. Separate opt-in switch in Settings (off by default); a local notification at 19:30 on Fridays and Sundays (twice a week) and never on a day the player already played a room game.
  2. Tapping it opens the create-room screen; no push token, no server (ADR-0005).
  3. Under-13 profiles follow the same rules as the BJ-240 reminders; sv/en/ro text.
- **Tests (write first):** planner frequency cap, skip on played days, opt-in default off, deep link target.
- **Definition of Done:** §14.7

### BJ-454 · Friend request notification and "add as friend" after a game

- **Type:** Story · **Priority:** Low · **Phase:** 1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-223, BJ-241
- **Requirements:** FR-101
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As a player, I want to be told when someone sends me a friend request, and to add the players I just played with, so friendships grow from real games (owner request 2026-12-12). The owner asked to build it now, before the freeze ends (2026-12-12).
- **Acceptance criteria:**
  1. After a room game the podium shows "Bli vänner?" with "Lägg till" for each player of the game who is not yet a friend or already asked (no upsell; the server refuses across a block).
  2. A received request shows a "1 ny vänförfrågan" row on Home that opens the friends list; a push is sent only if the player opted in to friend notifications (BJ-241 switch), at most one per sender per day, nothing across a block.
  3. The push part waits for the Expo push processor (OQ-84, owner task 5); the in-app part does not.
- **Tests (write first):** SQL: rate limit and blocks for request pushes; app: podium add-friend button, badge, push only when opted in.
- **Definition of Done:** §14.7

---

## BJ-E12 · Settings, privacy and account

> Goal: players control their settings and data (GDPR export and delete). Covers FR-095, FR-110, FR-111, FR-112, FR-113. Also NFR-PRIV-3, NFR-PRIV-5, LEG-1, LEG-5.

### BJ-250 · Settings screen (nickname/avatar, language, sound, music, haptics, notifications, consent, chat default, blocked users)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-134
- **Requirements:** FR-110
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want one settings screen for everything personal, so I'm in control (FR-110).
- **Acceptance criteria:**
  1. Sections: nickname/avatar, language (Svenska/English), sound, music, haptics, notifications, analytics consent, chat default, blocked users.
  2. "Radera mina data" and "Exportera mina data" are visible without scrolling on a 5" phone.
  3. Every control has a Swedish screen-reader label; settings persist server-side in `profiles.settings`.
- **Tests (write first):** Component tests per section.
- **Definition of Done:** §14.7

### BJ-251 · Delete my data (≤ 2 taps): `delete_my_data` RPC + auth revoke + integration tests

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-250
- **Requirements:** FR-111, NFR-PRIV-5, LEG-1, NFR-PRIV-3
- **Labels:** backend, privacy · **Track:** DB+APP
- **Description:** As a player, I want to delete all my data in two taps, so I can leave completely (FR-111).
- **Acceptance criteria:**
  1. Settings → "Radera mina data" → confirm: ≤ 2 taps.
  2. `delete_my_data` removes profile, stats, saved sets, reports authored, blocks, entitlement rows and daily answers, then deletes the `auth.users` row.
  3. An integration test scans every table for the user id afterwards and finds 0 rows.
  4. Local storage is cleared and the app returns to first launch; anything not removable immediately is purged within 30 days.
- **Tests (write first):** SQL integration test across all tables; component test for the 2-tap flow.
- **Definition of Done:** §14.7

### BJ-252 · Export my data as JSON via share sheet

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-250
- **Requirements:** FR-112, NFR-PRIV-5, LEG-1
- **Labels:** backend, privacy · **Track:** DB+APP
- **Description:** As a player, I want to export my data as JSON, so I can see what is stored (FR-112).
- **Acceptance criteria:**
  1. `export_my_data` returns profile, settings, stats, saved sets, entitlements, blocks, reports authored and daily answers (≤ 7 d).
  2. The app shares it as a `.json` file through the share sheet.
  3. An integration test seeds every table and checks the export contains each item.
- **Tests (write first):** SQL integration test; component test.
- **Definition of Done:** §14.7

### BJ-253 · Om appen: version, privacy, terms, licences, contact

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-121
- **Requirements:** FR-113, LEG-5, FR-095
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want an "Om appen" screen, so I can see version, policies, licences and contact (FR-113).
- **Acceptance criteria:**
  1. Shows app version and build, links to privacy policy and terms (GitHub Pages), and contact e-mail.
  2. Lists licences/attributions from the generated licence JSON (LEG-5).
  3. Reachable from Settings in one tap; every link has a screen-reader label.
- **Tests (write first):** Component test with fixture licence data.
- **Definition of Done:** §14.7

### BJ-333 · Sounds (CC0) and haptics with Settings toggles

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-250, BJ-121
- **Requirements:** §9.2, FR-110, LEG-5
- **Labels:** app, content · **Track:** APP+CONTENT
- **Description:** As a player, I want satisfying sounds and haptics that I can turn off, so key moments feel good (§9.2).
- **Acceptance criteria:**
  1. CC0 sound effects (e.g. Kenney) for letter reveal, STOPP and podium, licences in `docs/LICENSES.md`.
  2. Sound, music and haptics toggles in Settings take effect immediately; sound off by system silent mode.
  3. Total audio size ≤ 1 MB.
- **Tests (write first):** Unit tests for the sound service toggles; licence check.
- **Definition of Done:** §14.7

---

## BJ-E13 · Purchases

> Goal: fair one-time purchases with server-verified entitlements and no upsell during play. Covers FR-028, FR-120, FR-121, FR-122, FR-123, FR-124. Also NFR-SEC-7, LEG-4.

### BJ-260 · Entitlements: table, `has_pro()`, RevenueCat webhook Edge Function (shared secret, logged changes)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-115
- **Requirements:** FR-123, NFR-SEC-7, LEG-4, §8.4
- **Labels:** backend, pro · **Track:** DB
- **Description:** As the server, I want entitlements from verified store purchases only, so Pro limits cannot be forged (FR-123).
- **Acceptance criteria:**
  1. `entitlements (user_id, product_id, active, source, updated_at)` plus an `entitlement_log`; clients cannot write them (RLS).
  2. `has_pro(uid)`, `has_pack(uid, pack)` (true for `all_packs`) and `get_entitlements` return `{ pro, packs, allPacks }`.
  3. Edge Function `revenuecat-webhook` rejects a missing or wrong shared secret with 401 (constant-time compare).
  4. Purchase, refund/cancellation and transfer events activate/deactivate rows; events are idempotent by event id; every change is logged.
- **Tests (write first):** Deno tests for signature and event mapping; SQL tests for the helpers and RLS.
- **Definition of Done:** §14.7

### BJ-261 · Store screen (Pro, packs, Alla paket) with prices from store, Återställ köp; purchases service abstraction

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-260
- **Requirements:** FR-120, FR-122, LEG-4, §8.3
- **Labels:** app, pro · **Track:** APP
- **Description:** As a player, I want a store screen with fair prices, so I can buy Pro or packs and restore them (FR-120, FR-122).
- **Acceptance criteria:**
  1. A `PurchasesService` interface with a RevenueCat implementation and a fake for tests.
  2. Lists Pro (49 kr), each pack (19 kr) and Alla paket (79 kr) with localised, VAT-inclusive prices from the store, never hard-coded.
  3. "Återställ köp" restores and refreshes `get_entitlements`.
  4. Handles cancelled, pending and billing-unavailable states; `store_viewed` and `purchase_completed` tracked.
- **Tests (write first):** Component tests with the fake service.
- **Definition of Done:** §14.7

### BJ-262 · Pro effects in client: limits reflect server, Pro badge with opt-out

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-261
- **Requirements:** FR-121, FR-028, FR-123
- **Labels:** app, pro · **Track:** APP+DB
- **Description:** As a Pro player, I want the app to reflect my unlocks, so I can use them right away (FR-121).
- **Acceptance criteria:**
  1. The client reads `get_entitlements`; UI unlocks 50-player rooms, unlimited custom categories, saved sets, extended stats and permanent seasonal sets.
  2. After a purchase the app polls until the webhook has granted Pro (≤ 30 s, then a "pending" note).
  3. The Pro badge shows in lobbies unless the player opts out (`showProBadge`).
  4. The server stays authoritative: a forged client flag still gets `pro_required`.
- **Tests (write first):** Component tests; SQL test for the forged flag.
- **Definition of Done:** §14.7

### BJ-263 · Gentle limit-hit upsell + guard: no upsell during play/validation/podium

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-262
- **Requirements:** FR-124
- **Labels:** app, pro · **Track:** APP
- **Description:** As a player, I want no sales pitch while playing, so the game feels clean (FR-124).
- **Acceptance criteria:**
  1. `canShowUpsell(state)` returns false in every in-game state from LETTER_REVEAL to GAME_OVER (incl. the podium); only home, settings, store, create-room and join error screens allow it (OQ-25).
  2. On `room_full` the note reads "Rummet är fullt (10). Med Pro: upp till 50."; on custom-category and set limits the matching gentle note shows.
  3. Notes are inline text with an optional link, never a modal; `limit_hit` is tracked.
- **Tests (write first):** Unit tests for the guard over all states; component tests for the notes.
- **Definition of Done:** §14.7

---

## BJ-E14 · Statistics

> Goal: personal stats, extended for Pro. Covers FR-130, FR-131.

### BJ-270 · Stats aggregation at game end (games, wins, avg/round, best round, letters, streak)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** FR-130
- **Labels:** backend · **Track:** DB
- **Description:** As a player, I want my stats kept after games are deleted, so my profile shows my history (FR-130).
- **Acceptance criteria:**
  1. At GAME_OVER `player_stats` is updated: games played, wins (shared first counts), rounds, total points, best round, letter counts.
  2. The update is idempotent per game.
  3. Stats survive the 24 h deletion of game content.
- **Tests (write first):** SQL tests incl. retention interaction.
- **Definition of Done:** §14.7

### BJ-271 · Profile stats screen

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-270
- **Requirements:** FR-130
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want a profile with my stats, so I can track my progress (FR-130).
- **Acceptance criteria:**
  1. Shows games played, wins, average points per round, best round, most-used letter and daily streak.
  2. Empty state for new players.
  3. Data comes from `get_my_stats` (server), never computed from local history.
- **Tests (write first):** Component tests.
- **Definition of Done:** §14.7

### BJ-272 · Pro extended stats (per-category success, rarest answers, head-to-head)

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-271
- **Requirements:** FR-131
- **Labels:** backend, app, pro · **Track:** DB+APP
- **Description:** As a Pro player, I want deeper stats, so I can brag with detail (FR-131).
- **Acceptance criteria:**
  1. Per-category success rate, rarest valid answers (own only) and head-to-head against frequent co-players.
  2. Aggregates are captured at game end (game content is deleted after 24 h).
  3. Non-Pro requests → `pro_required`.
- **Tests (write first):** SQL and component tests.
- **Definition of Done:** §14.7

---

## BJ-E15 · Platforms

> Goal: shippable Android build, iOS-ready, web join later. Covers FR-140, FR-141, FR-142. Also NFR-PERF-5, NFR-COMP-1, NFR-COMP-2.

### BJ-280 · Android build config: app.json, package id, App Links intent filters, Gradle release build workflow (manual/nightly), size budget check

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-141
- **Requirements:** FR-140, NFR-PERF-5, NFR-COMP-1, NFR-COMP-2
- **Labels:** build · **Track:** APP
- **Description:** As the owner, I want a reproducible Android release build, so we can ship to Google Play (FR-140).
- **Acceptance criteria:**
  1. `app.json`: package id `se.bokstavsjakt.app` (placeholder until D1, OQ-21), versionCode/versionName, portrait phones and tablets.
  2. Intent filters with `autoVerify` for `https://<domain>/r/*` and the `bokstavsjakt://` scheme.
  3. A GitHub Actions workflow builds a release AAB on manual dispatch and nightly only (OQ-1), signing from secrets.
  4. A size check fails if the per-device download exceeds 40 MB; target API level meets Google Play's current requirement.
- **Tests (write first):** Config unit tests; workflow dry-run.
- **Definition of Done:** §14.7

### BJ-281 · iOS readiness (bundle id, universal links, no Android-only APIs)

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 2 SP
- **Status:** TODO
- **Depends on:** BJ-280
- **Requirements:** FR-141
- **Labels:** build · **Track:** APP
- **Description:** As the owner, I want the app ready for iOS, so we can ship there when the Director decides (FR-141).
- **Acceptance criteria:**
  1. Bundle id and universal links configured; no Android-only API without a fallback.
  2. The iOS simulator build compiles in CI on manual dispatch.
  3. Purchases and Sign in with Apple are prepared behind the D2 decision; no Apple fee is incurred before it.
- **Tests (write first):** Config tests; manual build.
- **Definition of Done:** §14.7

### BJ-282 · Web join (Expo web) from browser link

- **Type:** Story · **Priority:** Medium · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-280
- **Requirements:** FR-142
- **Labels:** app, web · **Track:** APP
- **Description:** As a guest without the app, I want to join from a browser, so I can play instantly (FR-142).
- **Acceptance criteria:**
  1. The Expo web build opens `/r/<CODE>` and supports join, lobby, play, validation and results.
  2. Hosted on GitHub Pages at $0.
  3. Purchases are not offered on web; the guest sees "Ladda ner appen" instead of upsell.
- **Tests (write first):** Web smoke tests with Maestro/Playwright.
- **Definition of Done:** §14.7

---

## BJ-E16 · School mode (v2)

> Goal: a classroom mode for teachers (v2). Covers FR-150, FR-151, FR-152.

### BJ-285 · Class room (≤ 35) with projector view, nickname-only pupils

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** TODO
- **Depends on:** BJ-182
- **Requirements:** FR-150
- **Labels:** school · **Track:** DB+APP
- **Description:** As a teacher, I want a class room for up to 35 pupils with a projector view, so I can run a warm-up (FR-150).
- **Acceptance criteria:**
  1. Class rooms hold ≤ 35 players; pupils join by code with nickname only.
  2. A large projector view shows letter, timer and progress.
  3. Pupils need no account beyond the silent anonymous one; no age dialog blocks class play.
- **Tests (write first):** SQL and component tests.
- **Definition of Done:** §14.7

### BJ-286 · School-safe packs, chat forced off, teacher removes nicknames

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** IN-PROGRESS (content done)
- **Depends on:** BJ-285
- **Requirements:** FR-151
- **Labels:** school · **Track:** CONTENT+APP
- **Description:** As a teacher, I want school-safe content and control, so class play stays safe (FR-151).
- **Acceptance criteria:**
  1. Chat forced off; school packs (geografi, NO, SO, engelska ord).
  2. The teacher can remove nicknames.
  3. School packs pass the profanity filter and have dictionaries.
- **Tests (write first):** SQL and content tests.
- **Definition of Done:** §14.7

### BJ-287 · School licence purchase (invoice / web checkout)

- **Type:** Task · **Priority:** Low · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** BJ-285
- **Requirements:** FR-152
- **Labels:** school · **Track:** DIRECTOR
- **Description:** Task (Director): set up the school licence sale by invoice or web checkout (FR-152).
- **Acceptance criteria:**
  1. Price validated (~495 kr per school per year) and checkout/invoice route chosen.
  2. Licence grants are recorded as entitlements.
  3. The licence terms and invoicing route are documented in `docs/SCHOOL.md`.
- **Tests (write first):** Manual checklist.
- **Definition of Done:** §14.7

---

## BJ-E17 · Localisation

> Goal: new languages as data (v2: Romanian). Covers FR-161, FR-162.

### BJ-290 · Romanian language pack (ț/ș/ă/â/î, library)

- **Type:** Story · **Priority:** Low · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-104
- **Requirements:** FR-162, FR-161
- **Labels:** i18n · **Track:** CORE+CONTENT
- **Description:** As a Romanian player, I want the game in Romanian, so the codebase proves new markets are data (FR-162).
- **Acceptance criteria:**
  1. Romanian alphabet and pool with ă, â, î, ș, ț as data; folding rules per language.
  2. Romanian category library and vectors; no game-core code changes needed.
  3. Romanian UI strings are a new i18n file; the CI key-parity check covers it.
- **Tests (write first):** Vector tests for Romanian normalisation.
- **Definition of Done:** §14.7

### BJ-351 · Română as a UI language, chosen on the first screen

- **Type:** Story · **Priority:** Medium · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-290, BJ-133, BJ-250
- **Requirements:** FR-162, FR-160, FR-001, FR-110
- **Labels:** i18n, onboarding · **Track:** APP+DB+CORE
- **Description:** As a Romanian-speaking player, I want to pick my language before the tutorial, so every screen is in a language I read (owner request 2026-12-08, OQ-52).
- **Acceptance criteria:**
  1. A fresh install opens on "Välj språk / Alege limba" (Svenska, Română) before the intro; the phone's language is suggested and the screen switches at once.
  2. The first intro card says more languages are available and where to change them.
  3. `ro.ts` has exactly the keys of `sv.ts`; Settings offers Svenska/Română; English stays hidden (OQ-61).
  4. `ProfileSettings.uiLanguage` accepts `ro` (protocol 5) and `update_profile` stores it.
  5. Content without Romanian text (categories, avatars, seasons, packs) shows the Romanian library name when the English names match, else English; quick phrases are translated.
  6. Rooms are still played in Swedish (OQ-38); Romanian rooms are separate work.
- **Tests (write first):** ro key parity, LanguageScreen and onboarding route tests, settings switch, protocol snapshot, SQL test for `uiLanguage: 'ro'`.
- **Definition of Done:** §14.7

---

## BJ-E18 · Release and store

> Goal: name, prices, listing, testers and rollout ready for the store. Covers FR-095, FR-140, FR-160. Also NFR-REL-5, NFR-REL-6, NFR-PRIV-1, LEG-2, LEG-4, LEG-7.

### BJ-300 · Director: trademark search SE + EUIPO

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Assignee:** Director
- **Depends on:** none
- **Requirements:** LEG-7, D1
- **Labels:** legal · **Track:** DIRECTOR
- **Description:** Task (Director): check the final name in the Swedish (PRV) and EUIPO trademark registers before submission (LEG-7, D1). **Closed 2026-12-11:** the owner confirmed Kubi as the final name; ids changed in BJ-443 (OQ-98).
- **Acceptance criteria:**
  1. Searches done for the final name and close variants in classes 9, 28 and 41.
  2. Result recorded in `docs/OPEN-QUESTIONS.md` and the name decision (D1) closed.
  3. If the name is taken, a new name is chosen before any store upload (package id, OQ-21).
- **Tests (write first):** n/a (Director checklist).
- **Definition of Done:** §14.7

### BJ-301 · Director: confirm prices and RevenueCat products

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** none
- **Requirements:** D3, D4, §8.3
- **Labels:** business · **Track:** DIRECTOR
- **Description:** Task (Director): confirm prices and create the store and RevenueCat products (D3, D4).
- **Acceptance criteria:**
  1. Prices confirmed (Pro 49 kr, pack 19 kr, Alla paket 79 kr) or changed in the PRD.
  2. Play Console products and RevenueCat entitlements `pro`, `pack_<id>`, `all_packs` created.
  3. Webhook shared secret stored only in Supabase function secrets.
- **Tests (write first):** n/a (Director checklist); webhook smoke test once configured.
- **Definition of Done:** §14.7

### BJ-302 · Store listing (sv) with ASO keywords, screenshots, no competitor names; Director approves

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** IN-PROGRESS (draft ready, Director approval pending)
- **Assignee:** Claude Code (build) + Director (approval/console steps)
- **Depends on:** BJ-191
- **Requirements:** §4 ASO, §1.1, FR-095
- **Labels:** store · **Track:** DOCS+DIRECTOR
- **Description:** Task: write the Swedish store listing and screenshots; the Director approves and submits it.
- **Acceptance criteria:**
  1. Title, short and full description in Swedish using the §4 ASO keywords; no competitor names.
  2. Screenshots from the real app (Folkkonst look); support e-mail and privacy policy link included.
  3. Mentions "inga reklamavbrott" truthfully (no ad SDK).
- **Tests (write first):** Listing text check: no competitor names, length limits.
- **Definition of Done:** §14.7

### BJ-303 · Director: recruit ≥ 12 closed testers for 14 days

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** none
- **Requirements:** §14.12
- **Labels:** release · **Track:** DIRECTOR
- **Description:** Task (Director): recruit ≥ 12 closed testers for 14 days, as Google Play requires for new personal accounts (§14.12).
- **Acceptance criteria:**
  1. ≥ 12 testers opted in and active for 14 consecutive days.
  2. Feedback collected in issues.
  3. Tester sign-up instructions (opt-in link) are shared with the testers.
- **Tests (write first):** n/a (Director checklist).
- **Definition of Done:** §14.7

### BJ-304 · Minimum supported version check (app_config, soft prompt / hard block)

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-155
- **Requirements:** NFR-REL-6
- **Labels:** backend, app · **Track:** DB+APP
- **Description:** As the owner, I want to stop old app versions that break the protocol, so players never see a broken game (NFR-REL-6).
- **Acceptance criteria:**
  1. `app_config` holds `min_version`, `recommended_version` and flags; `get_app_config({ appVersion })` returns `updateRequired`/`updateRecommended`.
  2. Below recommended: a dismissible prompt; below minimum: a blocking "Uppdatera appen" screen with a store link.
  3. RPCs from a client below the minimum protocol return `update_required`.
- **Tests (write first):** SQL tests; component tests for both prompts.
- **Definition of Done:** §14.7

### BJ-305 · Release process doc + Swedish changelog template

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** none
- **Requirements:** §14.12
- **Labels:** docs · **Track:** DOCS
- **Description:** Task: document the release process and a Swedish changelog template (§14.12).
- **Acceptance criteria:**
  1. `docs/RELEASE.md`: internal → closed (≥ 12 testers, 14 days) → production staged rollout 20 % → 100 %; semantic versioning.
  2. A Swedish store changelog template.
  3. The doc lists the pre-release checks: verify green, QA checklist, load test, a11y, security and privacy reviews.
- **Tests (write first):** Docs check that the file exists and is linked from README.
- **Definition of Done:** §14.7

### BJ-330 · Director: Swedish copy review before release

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** BJ-191
- **Requirements:** §9.4, FR-160
- **Labels:** copy, release · **Track:** DIRECTOR
- **Description:** Task (Director): review all Swedish copy before release (§9.4).
- **Acceptance criteria:**
  1. The Director reviews `app/src/i18n/sv.ts`, the store listing and the web pages.
  2. Changes are applied in a follow-up commit with the story key.
  3. Tone follows §9.4: "du" form, short sentences, never mocking.
- **Tests (write first):** n/a (Director checklist).
- **Definition of Done:** §14.7

### BJ-334 · Director: Play Console setup (15 % fee tier, app signing, Data safety, content rating 13+, internal track)

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** BJ-280
- **Requirements:** FR-140, LEG-2, LEG-4, NFR-PRIV-1, §8.4
- **Labels:** store, release · **Track:** DIRECTOR
- **Description:** Task (Director): set up the Play Console app so builds can be uploaded (FR-140, §8.4).
- **Acceptance criteria:**
  1. App created; enrolled in the 15 % service-fee tier; Play App Signing on; upload key stored as GitHub secrets.
  2. Data safety form matches NFR-PRIV-1; content rating questionnaire targets 13+.
  3. App Links fingerprint added to `assetlinks.json`; internal testing track ready.
- **Tests (write first):** n/a (Director checklist).
- **Definition of Done:** §14.7

### BJ-335 · Director: production staged rollout 20 % → 100 %

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** TODO
- **Assignee:** Director
- **Depends on:** BJ-302, BJ-303, BJ-334
- **Requirements:** FR-140, NFR-REL-5, §14.12
- **Labels:** release · **Track:** DIRECTOR
- **Description:** Task (Director): run the production staged rollout after the closed test (§14.12).
- **Acceptance criteria:**
  1. Closed test passed (≥ 12 testers, 14 days) and the MVP exit criteria of §15 met.
  2. Production rollout 20 % → 100 % with crash-free sessions ≥ 99.5 % watched between steps.
  3. A Swedish store changelog is published with the release (BJ-305 template).
- **Tests (write first):** n/a (Director checklist).
- **Definition of Done:** §14.7

### BJ-336 · get_review returns the outcome of a closed review category

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-180, BJ-182
- **Requirements:** FR-042
- **Labels:** backend, protocol · **Track:** DB
- **Description:** As a reviewer, I want to see each answer's outcome right after a category closes, so the validation screen can flash giltig / ogiltig (BJ-183 AC4, OQ-51).
- **Acceptance criteria:**
  1. `ReviewGroup.outcome` is `null` while the category is open and `{ valid, reports }` once it has closed or the round is DONE (PROTOCOL_VERSION 2).
  2. A group is valid only when every member is; `reports` is the highest member count; auto-invalid groups are `{ valid: false, reports: 0 }`.
  3. No new broadcast (message budget unchanged).
- **Tests (write first):** SQL integration test; protocol fixtures and snapshot.
- **Definition of Done:** §14.7

### BJ-337 · room_status RPC for "Senaste rum" (server part of BJ-142)

- **Type:** Story · **Priority:** Low · **Phase:** v1.1 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-151
- **Requirements:** FR-012, NFR-SEC-5
- **Labels:** backend, protocol · **Track:** DB
- **Description:** As a player, I want my recent rooms checked without joining them, so the "Senaste rum" list shows only open rooms (BJ-142 AC2).
- **Acceptance criteria:**
  1. `room_status({ codes })` (1–5 codes) returns `{ code, open, playerCount }` per code in request order, without joining (PROTOCOL_VERSION 3).
  2. Closed and unknown codes are `open: false, playerCount: 0`; players who left are not counted.
  3. 20 calls per hour per user (`rate_limited`); invalid code lists → `invalid_payload`.
- **Tests (write first):** SQL integration test; protocol fixtures and snapshot.
- **Definition of Done:** §14.7

---

## BJ-E19 · Quality and NFR verification

> Goal: every NFR verified: retention, capacity, cost, load, accessibility, security, privacy, E2E, observability. Covers FR-025, FR-029, FR-080. Also NFR-PERF-1, NFR-PERF-2, NFR-PERF-3, NFR-PERF-4, NFR-SCALE-2, NFR-SCALE-3, NFR-SCALE-4, NFR-REL-4, NFR-REL-5, NFR-SEC-1, NFR-SEC-2, NFR-SEC-3, NFR-SEC-4, NFR-SEC-5, NFR-SEC-6, NFR-SEC-7, NFR-SEC-8, NFR-SEC-9, NFR-PRIV-1, NFR-PRIV-2, NFR-PRIV-3, NFR-PRIV-4, NFR-PRIV-5, NFR-ACC-1, NFR-ACC-2, NFR-ACC-3, NFR-ACC-4, NFR-ACC-5, NFR-OBS-2, NFR-OBS-3, NFR-COST-1, NFR-COST-2, NFR-COST-3, LEG-1, LEG-2, LEG-6.

### BJ-310 · Retention jobs: game content 24 h, daily answers 7 d, moderation 90 d, deleted accounts 30 d

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-212
- **Requirements:** NFR-SCALE-4, NFR-PRIV-3
- **Labels:** backend, privacy · **Track:** DB
- **Description:** As the privacy owner, I want automatic deletion of old data, so we keep only what we need (NFR-PRIV-3).
- **Acceptance criteria:**
  1. Rooms, rounds, answers and reports of answers are deleted 24 h after game end.
  2. Daily answers are aggregated into `daily_stats` after the day and individual rows deleted after 7 days.
  3. Moderation snapshots are deleted after 90 days; deleted accounts are purged within 30 days.
  4. Jobs are scheduled with pg_cron and idempotent.
- **Tests (write first):** SQL time-travel tests per rule.
- **Definition of Done:** §14.7

### BJ-311 · Usage dashboard view + daily usage row + GitHub Actions 70 % alert

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-310
- **Requirements:** NFR-SCALE-3
- **Labels:** backend, ops · **Track:** DB+ORCH
- **Description:** As the owner, I want to see free-tier usage and get warned, so we never get a bill (NFR-SCALE-3).
- **Acceptance criteria:**
  1. A daily pg_cron job writes a `usage_daily` row (DB size, broadcast count, MAU, rooms, games).
  2. View `usage_vs_limits` shows % of each free-tier limit (limits stored in `app_config`).
  3. A scheduled GitHub Actions check fails (e-mails the owner) at ≥ 70 % of any limit.
- **Tests (write first):** SQL tests for the job and view; workflow script unit test.
- **Definition of Done:** §14.7

### BJ-312 · CAPACITY.md with computed message budget and games/month

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** NFR-SCALE-2, NFR-PERF-4
- **Labels:** docs · **Track:** DOCS
- **Description:** Task: compute the capacity of the free plan, so we know how many games fit (NFR-SCALE-2).
- **Acceptance criteria:**
  1. `docs/CAPACITY.md` computes messages per round and per game for 2, 10 and 50 players from the protocol.
  2. It states games per month within ~2M messages and concurrent rooms within ~200 connections, with limits verified on the build date (OQ-9).
  3. The 50-player round count is ≤ 300 messages per client.
- **Tests (write first):** A unit test recomputes the table from the protocol constants.
- **Definition of Done:** §14.7

### BJ-313 · COSTS.md for every service; cost invariant

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** none
- **Requirements:** NFR-COST-1, NFR-COST-2, NFR-COST-3
- **Labels:** docs · **Track:** DOCS
- **Description:** Task: document every service's cost and enforce the $0 invariant (NFR-COST-1).
- **Acceptance criteria:**
  1. `docs/COSTS.md` lists each service, free-tier limits, expected cost $0 and upgrade trigger (§16).
  2. A CI check fails if an ad SDK or a paid/LLM API client appears in dependencies.
  3. The DoD reminds to flag any bill-creating change to the Director before merging.
- **Tests (write first):** Unit test for the dependency deny-list check.
- **Definition of Done:** §14.7

### BJ-314 · Load simulation: 50 simulated players through a full round counting realtime messages

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** NFR-PERF-1, NFR-PERF-4
- **Labels:** backend, perf · **Track:** DB
- **Description:** As the owner, I want a 50-player load simulation, so big rooms are proven before release (NFR-PERF-4).
- **Acceptance criteria:**
  1. A Node script runs 50 headless clients through a full round (answers, 8 review screens, results).
  2. It counts realtime messages per client: ≤ 300.
  3. Against a real Supabase project it measures STOPP → overlay latency; p95 ≤ 500 ms is reported.
  4. Results are written to `docs/CAPACITY.md`.
- **Tests (write first):** The script runs in CI against the SQL harness for the message count; the latency run is manual before release.
- **Definition of Done:** §14.7

### BJ-315 · Accessibility audit: labels, contrast test, 200 % font scale, reduced motion

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-191
- **Requirements:** NFR-ACC-1, NFR-ACC-2, NFR-ACC-3, NFR-ACC-4, NFR-ACC-5, LEG-6
- **Labels:** a11y · **Track:** APP
- **Description:** As a player with a disability, I want the app to be fully accessible, so I can play too (NFR-ACC-1).
- **Acceptance criteria:**
  1. An automated test renders every screen and asserts every interactive element has a Swedish accessibility label.
  2. Token contrast tests pass in light and dark; valid/invalid states have icon + text.
  3. Snapshot tests at 200 % font scale show no clipped critical UI.
  4. Reduced motion disables the letter spin; the host can choose 30 s or manual review timers.
- **Tests (write first):** The audit suite runs in CI; a short TalkBack manual pass is added to the QA checklist.
- **Definition of Done:** §14.7

### BJ-316 · Security review checklist (RLS denied cases, rate limits, secrets, audit)

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-260
- **Requirements:** NFR-SEC-1, NFR-SEC-2, NFR-SEC-3, NFR-SEC-4, NFR-SEC-5, NFR-SEC-6, NFR-SEC-7, NFR-SEC-8, NFR-SEC-9
- **Labels:** security · **Track:** ORCH
- **Description:** Task: run a security review against NFR-SEC-1..9 before release.
- **Acceptance criteria:**
  1. `docs/SECURITY.md` maps each NFR-SEC item to the tests that prove it (written as `docs/SECURITY-REVIEW.md`, OQ-64).
  2. RLS denied cases exist for every table; rate limits verified: rooms 10/h, joins, password 5 failures/10 min, chat 1/2 s, reports 20/day.
  3. Secret scan and audit gate pass; the webhook secret is checked; every payload schema is strict.
  4. Findings become new stories (BJ-336+): BJ-345, BJ-346.
- **Tests (write first):** The checklist links to existing tests; no new code unless gaps.
- **Definition of Done:** §14.7

### BJ-345 · Per-user request budget for RPCs without their own rate limit

- **Type:** Story · **Priority:** Medium · **Phase:** v1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-316
- **Requirements:** NFR-SEC-5
- **Labels:** security, backend · **Track:** DB
- **Description:** As the operator, I want a per-user request budget on every RPC, so a script cannot burn the free-tier quota through RPCs that have no limit of their own (SECURITY-REVIEW.md S3, S4).
- **Acceptance criteria:**
  1. `bj.pre_request` (or a shared helper) counts requests per user and RPC group in a sliding window from `app_config.limits`, and answers `rate_limited { action: "requests" }` above it; normal play (heartbeat every 10 s, a full round) stays far below it.
  2. `update_profile`, `set_block`, `save_category_set`, `delete_category_set` and `export_my_data` get explicit per-user limits.
  3. The Director confirms the anonymous sign-in limit per IP in Supabase Auth and records whether CAPTCHA is enabled (Director check, OQ-72).
- **Tests (write first):** SQL tests with the test clock for each limit, and a load-test check that a full game stays under the budget.
- **Definition of Done:** §14.7

### BJ-346 · Secret scan before commit and over the git history

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-316
- **Requirements:** NFR-SEC-6
- **Labels:** security, ci · **Track:** ORCH
- **Description:** Task: catch a secret before it is pushed, and find any that already are in the history (SECURITY-REVIEW.md S5).
- **Acceptance criteria:**
  1. A documented, dependency-free git pre-commit hook runs `scripts/check-secrets.mjs` on the staged files.
  2. A CI job (manual and weekly) scans every commit of the history with the same patterns and fails on a finding.
- **Tests (write first):** Script tests for the staged-file and history modes.
- **Definition of Done:** §14.7

### BJ-317 · Privacy review + PRIVACY.md records of processing

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-251
- **Requirements:** LEG-1, LEG-2, NFR-PRIV-1, NFR-PRIV-2, NFR-PRIV-3, NFR-PRIV-4, NFR-PRIV-5
- **Labels:** privacy · **Track:** DOCS
- **Description:** Task: privacy review and records of processing (LEG-1).
- **Acceptance criteria:**
  1. `docs/PRIVACY.md` lists each purpose, lawful basis, data, retention and processor (Supabase, PostHog, Sentry, RevenueCat, Google).
  2. A schema test asserts no e-mail, phone, location or advertising-id column exists.
  3. Consent-before-analytics, retention jobs and export/delete tests are referenced.
- **Tests (write first):** Schema test plus links to existing tests.
- **Definition of Done:** §14.7

### BJ-318 · Maestro E2E flows (create → join → round → validate → results; delete data) + nightly workflow

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** IN-PROGRESS (flows, bot and nightly workflow done; first emulator run waits for the E2E backend, OQ-59)
- **Depends on:** BJ-191
- **Requirements:** §13 E2E
- **Labels:** e2e · **Track:** APP
- **Description:** As the owner, I want end-to-end tests of the critical flows, so releases don't break them (§13).
- **Acceptance criteria:**
  1. Maestro flows: create → join via link → play a round → validate → results; delete data.
  2. A nightly GitHub Actions workflow runs them on an Android emulator.
  3. A purchase flow on the test track is listed in the QA checklist.
- **Tests (write first):** The Maestro flows themselves.
- **Definition of Done:** §14.7

### BJ-319 · pg_cron every minute: advance or close stale rooms; close idle 30 min

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-182
- **Requirements:** NFR-REL-4, §6.9, FR-025
- **Labels:** backend · **Track:** DB
- **Description:** As the server, I want a minute-by-minute sweep, so no room is ever stuck (NFR-REL-4).
- **Acceptance criteria:**
  1. pg_cron runs `bj.sweep_rooms()` every minute.
  2. Rooms past their deadline with no connected clients are advanced.
  3. Empty LOBBY rooms and rooms idle 30 min in LOBBY or GAME_OVER become CLOSED.
  4. The sweep is idempotent and also applies host migration (BJ-153).
- **Tests (write first):** SQL time-travel tests.
- **Definition of Done:** §14.7

### BJ-320 · Weekly health summary job

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-311
- **Requirements:** NFR-OBS-3
- **Labels:** ops · **Track:** DB+ORCH
- **Description:** As the owner, I want a weekly health summary, so I notice problems early (NFR-OBS-3).
- **Acceptance criteria:**
  1. A weekly job summarises open rooms, function error counts and usage vs limits.
  2. The summary is posted as a GitHub Actions job summary (no paid service).
  3. It contains no user content or nicknames, only counts.
- **Tests (write first):** Unit test for the summary script.
- **Definition of Done:** §14.7

### BJ-321 · Consent-gated crash reporting with PII scrubbing

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-136
- **Requirements:** NFR-OBS-2, NFR-REL-5
- **Labels:** app · **Track:** APP
- **Description:** As the owner, I want crash reports only with consent and without PII, so we fix crashes legally (NFR-OBS-2).
- **Acceptance criteria:**
  1. Sentry initialises only with consent and a Director-provided DSN (OQ-5); otherwise a no-op.
  2. `beforeSend` scrubs nicknames, answers, chat and room codes.
  3. EU data region; crash-free sessions tracked toward ≥ 99.5 %.
- **Tests (write first):** Unit tests for gating and scrubbing.
- **Definition of Done:** §14.7

### BJ-322 · Performance checks: cold start budget, virtualised lists, 60 fps notes

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** IN-PROGRESS (lists virtualised and guarded by test/perf; device cold-start and fps measurements pending, QA-CHECKLIST §10)
- **Depends on:** BJ-191
- **Requirements:** NFR-PERF-2, NFR-PERF-3
- **Labels:** perf · **Track:** APP
- **Description:** Task: check performance budgets on a mid-range Android device.
- **Acceptance criteria:**
  1. Cold start to interactive home ≤ 3 s measured and recorded.
  2. All player lists are virtualised; answering and review hold 60 fps with 50 players (profiled).
  3. Results recorded in `docs/QA-CHECKLIST.md`.
- **Tests (write first):** Manual profiling plus a test asserting lists use the virtualised component.
- **Definition of Done:** §14.7

### BJ-323 · QA-CHECKLIST.md for Director device tests

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** none
- **Requirements:** §13 Manual
- **Labels:** docs · **Track:** DOCS
- **Description:** Task: write the Director's device test checklist (§13 Manual).
- **Acceptance criteria:**
  1. `docs/QA-CHECKLIST.md` covers real devices, store purchase and restore, notifications, deep links, delete data and TalkBack.
  2. Each item has pass/fail and date columns.
  3. It includes the Gherkin scenarios of PRD §18 as manual checks.
- **Tests (write first):** Docs check that the file exists.
- **Definition of Done:** §14.7

### BJ-331 · Feature flags in `app_config` (public rooms, free-text chat, seasonal override) read by server and client

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-221, BJ-304
- **Requirements:** §14.11, FR-029, FR-080
- **Labels:** backend, app, flags · **Track:** DB+APP
- **Description:** As the owner, I want feature flags for risky features, so I can switch them off without a release (§14.11).
- **Acceptance criteria:**
  1. `app_config.flags` holds `public_rooms` (default off), `free_text_chat` (default on) and `seasonal_override`.
  2. Server functions read the flags: free text with `free_text_chat` off → `chat_off`/`phrases_only`; public rooms hidden when off.
  3. The client reads flags from `get_app_config` and hides disabled features.
- **Tests (write first):** SQL tests per flag; component tests.
- **Definition of Done:** §14.7

### BJ-364 · Independent project audit report

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-316
- **Requirements:** NFR-SEC-1
- **Labels:** docs, quality · **Track:** DOCS
- **Description:** Task: an independent review of architecture, code, product, security, testing and operations at commit `690808c`, so the owner sees what stands between the repository and a release.
- **Acceptance criteria:**
  1. `PROJECT_AUDIT_REPORT.md` in the repository root has 20 sections, ratings, four readiness verdicts and a prioritised backlog; every finding is labelled verified, traced by a reviewer, hypothesis or not verifiable.
  2. The report contains no secret, key value or personal data and passes the secret scan.
  3. Findings become new stories with the next free keys when they are picked up; the first is BJ-363.
- **Tests (write first):** None (document); `npm run check:secrets` and Prettier cover the file.
- **Definition of Done:** §14.7

---

## BJ-E20 · Brand: Kubi

> Goal: the app is called **Kubi**, with Kubi the letter cube as mascot (owner decision 2026-12-05, OQ-62).

### BJ-338 · Rename the app to Kubi (display name, texts, web, store draft); internal ids unchanged

- **Type:** Story · **Priority:** High · **Phase:** 1.1 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-250
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** brand, app, web · **Track:** APP+DOCS
- **Description:** As a player, I want one short, memorable name everywhere, so I can find and recommend the game.
- **Acceptance criteria:**
  1. The app display name (app.json `name`), every user-visible text in sv/ro i18n, share texts, the Pages site titles and the store listing draft say "Kubi" (e.g. "Kubi Pro", "Spela Kubi med mig!").
  2. Package id, URL scheme, Supabase project, repo and Pages path stay unchanged until the trademark check (BJ-300) clears the name; the change list for them is written down in docs/OPEN-QUESTIONS.md OQ-62.
  3. No "Bokstavsjakt" remains in user-visible strings; a test guards it.
- **Tests (write first):** i18n scan test that no user-visible string contains the old name; existing text tests updated.
- **Definition of Done:** §14.7

### BJ-339 · Kubi mascot and the letter-reveal animation (laugh, spin, land on the letter)

- **Type:** Story · **Priority:** High · **Phase:** 1.1 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-173, BJ-338
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** brand, app, design · **Track:** APP+CONTENT
- **Description:** As a player, I want Kubi to draw the letter with a little show, so every round starts with a moment of suspense.
- **Acceptance criteria:**
  1. Kubi is an original SVG character (a rounded letter cube with a face; Dala palette), with at least the poses idle, laugh and wink; its licence entry is "original" in docs/LICENSES.md.
  2. Letter reveal: Kubi laughs, starts to spin while its faces flick through letters from the room pool (incl. Å Ä Ö), slows down and stops on the face showing the round letter, which pops; the show ends within the existing reveal window (≤ 2 s, never delaying the server clock) and a tap skips to the end.
  3. Reduced motion: no spin; Kubi winks and the letter fades in (≤ 300 ms). Screen readers still hear "Omgång n av m. Bokstaven är X." once; the reveal sound plays on landing.
  4. Kubi also appears on the onboarding start, empty states (lobby "Bjud in dina vänner!") and as the app icon / adaptive icon.
  5. No new animation dependency unless justified in the commit body (react-native Animated and react-native-svg are available).
- **Tests (write first):** Component tests with fake timers for the sequence, skip, reduced motion and the announcement; the a11y audit includes the new states.
- **Definition of Done:** §14.7

### BJ-443 · Kubi ids: package id, URL scheme and links (old scheme still accepted)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-300, BJ-338
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62, OQ-98)
- **Labels:** brand, app, web · **Track:** APP+DOCS
- **Description:** As the owner, I want the store ids to carry the final name before the first upload, because a Play package id can never change afterwards.
- **Acceptance criteria:**
  1. Expo `slug` is `kubi`, the scheme list is `kubi` then `bokstavsjakt`, and the Android package and iOS bundle id are `se.nyttaai.kubi`; the release guard checks the scheme list.
  2. Play links (app and web), `assetlinks.json`, the web join button, Maestro flows and the Google return address use the new ids.
  3. `kubi://r/<CODE>` and the old `bokstavsjakt://r/<CODE>` both open the join flow.
  4. Repo, Pages path, npm scope, Supabase project and product ids stay as they are (OQ-98).
- **Tests (write first):** brand test for the ids, release-guard test for the scheme list, deep-link and invite tests for both schemes, Play URL and Google redirect tests.
- **Definition of Done:** §14.7

### BJ-444 · Record the store title format: Kubi plus a descriptor in each store language

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-443
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-98)
- **Labels:** brand, docs · **Track:** DOCS
- **Description:** As the owner, I want one brand everywhere and a local descriptor in each store title, so people find the game with the words they search for in their own language.
- **Acceptance criteria:**
  1. OQ-98 and both store listing drafts record the format; the titles stay within 30 characters.
- **Tests (write first):** n/a (docs; `check-docs.mjs` keeps the title limits).
- **Definition of Done:** §14.7

### BJ-445 · Invite links, privacy pages and the web game on kubi.nytta-ai.se

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-411, BJ-443
- **Requirements:** FR-011, PROD-2 (docs/OPEN-QUESTIONS.md OQ-91)
- **Labels:** app, web · **Track:** APP+DOCS
- **Description:** As a player, I want an invite link to open the app directly, so joining a friend's room takes one tap.
- **Acceptance criteria:**
  1. `link-domain.mjs --set kubi.nytta-ai.se` applied: App Link `https://kubi.nytta-ai.se/r` (autoVerify), iOS associated domain, `pagesDomain`/`pagesBaseUrl` and `web/CNAME`; the app's fallback base URL is the same domain.
  2. New invites read `https://kubi.nytta-ai.se/r/<CODE>`; links on the old GitHub address still open the join flow.
  3. Store listing drafts name the real privacy URLs; the runbook and owner tasks list what is left (Pages custom domain, signing fingerprint, domain test).
- **Tests (write first):** app info default and bundled URLs, invite and deep-link parsing for both hosts, the lobby share text; the link consistency check in verify.
- **Definition of Done:** §14.7

### BJ-446 · Store titles: "Kubi: Stad, land, flod & mer" and "Kubi: Țări orașe ape și altele"

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-444
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-98)
- **Labels:** brand, docs · **Track:** DOCS
- **Description:** As the owner, I want the store titles to keep the searched game name and say there is more to play, so they attract more than the classic three categories.
- **Acceptance criteria:**
  1. Both listing drafts carry the new titles, each at most 30 characters (checked by `check-docs.mjs`).
- **Tests (write first):** n/a (docs; `check-docs.mjs` keeps the title limits).
- **Definition of Done:** §14.7

### BJ-447 · Turn on the optional Google account (save progress across phones)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-137, BJ-443
- **Requirements:** FR-004, P15 (docs/OPEN-QUESTIONS.md OQ-73)
- **Labels:** privacy, app, web · **Track:** DOCS+DB
- **Description:** As a player, I want to link my Google account, so my nickname, statistics and purchases follow me to a new phone.
- **Acceptance criteria:**
  1. The sv/ro/en privacy pages describe the optional Google account: what is stored (Google id, e-mail address, name), legal basis, retention and Google as sign-in provider, under a `#google` anchor; version 1.1.
  2. The data-safety note in the Swedish listing draft names the optional data.
  3. After the pages are live, `app_config.flags.googleLinking` is set to true (owner set up the Google client, the Supabase provider, manual linking and the redirect URL).
- **Tests (write first):** `scripts/__tests__/google-account-docs.test.mjs` checks the three privacy pages.
- **Definition of Done:** §14.7

### BJ-448 · Google sign-in in the browser game returns to the web page, not to kubi://

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-447
- **Requirements:** FR-004 (docs/OPEN-QUESTIONS.md OQ-73)
- **Labels:** app, web · **Track:** APP
- **Description:** As a player in the browser, I want "Koppla Google-konto" to work, so I can save my progress there too.
- **Acceptance criteria:**
  1. On the web the OAuth redirect is `<origin><baseUrl>/auth-callback/` and Google opens in the same tab; native apps keep `kubi://auth-callback`.
  2. The Pages build serves `/play/auth-callback/` (copy of the game's index.html), so the `?code=` reaches the callback route.
- **Tests (write first):** redirect for native and web, link call with the web redirect, workflow test for the callback page.
- **Definition of Done:** §14.7

### BJ-449 · Play signing fingerprint in assetlinks.json (invite links open the app)

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-445
- **Requirements:** FR-011, PROD-2 (docs/OPEN-QUESTIONS.md OQ-91)
- **Labels:** web, release · **Track:** DOCS
- **Description:** As a player, I want a tapped invite link to open Kubi directly, so I join the room without the web detour.
- **Acceptance criteria:**
  1. `web/.well-known/assetlinks.json` carries the SHA-256 of the Play app signing key for `se.nyttaai.kubi`.
  2. `npm run check:domain` passes against the live site.
- **Tests (write first):** the repo's assetlinks.json names the app.json package with real fingerprints.
- **Definition of Done:** §14.7

### BJ-450 · Native Google sign-in on Android (the consent screen names Kubi)

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-137, BJ-447, BJ-449
- **Requirements:** FR-004 (docs/OPEN-QUESTIONS.md OQ-73)
- **Labels:** app, account · **Track:** APP
- **Description:** As a player, I want the Google sign-in to show Kubi, not a strange Supabase address, so I trust it with my account.
- **Acceptance criteria:**
  1. On Android, "Koppla Google-konto" and "Logga in med Google" open the system account picker and send the ID token to Supabase (`linkIdentity` / `signInWithIdToken`), with the same outcomes and toasts as the browser flow.
  2. Closing the picker is a cancel, not an error; a Google account of another player says so.
  3. The browser game and iOS keep the redirect flow.
  4. `android.versionCode` is 2 so the build can be uploaded after 0.1.0 (1).
- **Tests (write first):** the picker wrapper (token, cancel, failure, Web client id), `nativeGoogleAuth` for link and sign-in, and the Settings section with a fake picker.
- **Definition of Done:** §14.7

### BJ-455 · Android build 0.1.0 (3) with the owner's 2026-12-12 requests

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-450, BJ-451, BJ-452, BJ-453, BJ-454
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with "Nästa fält", the new reminders and the friend features, so I can try them on a phone.
- **Acceptance criteria:**
  1. `android.versionCode` is 3, so Play accepts the upload after 0.1.0 (2).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (positive integer versionCode).
- **Definition of Done:** §14.7

### BJ-456 · Version name follows the build number before 1.0 (update banner works for testers)

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-304, BJ-455
- **Requirements:** NFR-REL-6
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want older test builds to see the "new version" banner, so testers update (owner, 2026-12-12).
- **Acceptance criteria:**
  1. Before 1.0 `expo.version` is `0.MINOR.<versionCode>`; `check:android` fails otherwise.
  2. The next build is 0.1.4 (versionCode 4); `docs/RELEASE.md` says when to raise `recommendedVersion` and `minVersion`.
- **Tests (write first):** `checkAppJson` accepts 0.1.7/7 and 1.0.0, refuses 0.1.0/7.
- **Definition of Done:** §14.7

### BJ-457 · EAS project id in app.json (push tokens for invites and friend requests)

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-454, BJ-456
- **Requirements:** NFR-REL-6
- **Labels:** release, push · **Track:** APP
- **Description:** As the owner, I want the app to ask Expo for a push token, so invite and friend-request pushes can reach testers once the processor is confirmed (owner task 5, OQ-84). The owner created EAS project `18800410-f97a-4001-999b-d0fa5b2d0283` (2026-12-12).
- **Acceptance criteria:**
  1. `expo.extra.eas.projectId` in `app/app.json` is the EAS project UUID; `check:android` fails without one.
  2. No push is sent until `push-sender` is deployed and `app_config.pushSender` is set (unchanged, OQ-84).
- **Tests (write first):** `checkAppJson` refuses a missing, empty or malformed project id.
- **Definition of Done:** §14.7

### BJ-458 · Push sender live and Firebase config for Android builds

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-457
- **Requirements:** FR-101
- **Labels:** release, push · **Track:** APP
- **Description:** As a player who turned invite pushes on, I want room invites and friend requests to reach my phone. The Director accepted Expo as processor (2026-12-12, OQ-84).
- **Acceptance criteria:**
  1. `push-sender` is deployed without JWT check and `app_config.pushSender` holds its URL; the minute job drains the queue (`{"sent":0,"dropped":0}` on an empty queue).
  2. `app.config.js` sets `android.googleServicesFile` from `GOOGLE_SERVICES_FILE`; the release workflow writes it from the `GOOGLE_SERVICES_JSON` secret and warns when the secret is missing. `google-services.json` is git-ignored.
  3. PRIVACY.md P16, OQ-84 and OWNER-TASKS record the decision.
- **Tests (write first):** `app.config.js` without env is unchanged, sets the web base path and the Firebase file.
- **Definition of Done:** §14.7

### BJ-459 · Season names keep their country's holiday name in every UI language

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-357, BJ-425
- **Requirements:** FR-064
- **Labels:** seasons, i18n · **Track:** APP
- **Description:** As a player whose app language differs from the room's country, I want a season titled with its own holiday name ("Wigilia", "Vánoce", "Χριστούγεννα"), not "Christmas". Reported by the owner (2026-12-12): every country's December season read "Sezon · Christmas".
- **Acceptance criteria:**
  1. `seasonName(set, ui)` is the set's name in the UI language, else its country's own name; an English UI reads English.
  2. The category picker, the home season card and the season-end reminder use it.
- **Tests (write first):** `seasonName` for pl/cs/el sets in ro/sv UIs and sv in en; the picker's season title in another UI language.
- **Definition of Done:** §14.7

### BJ-460 · Project settings let agents run Supabase migrations and SQL without a prompt

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** none
- **Requirements:** PRD §14
- **Labels:** tooling · **Track:** DOCS
- **Description:** The owner asked (2026-12-12) that database migrations and SQL run without asking each time. Cloud sessions read the committed `.claude/settings.json`, not the git-ignored local file.
- **Acceptance criteria:**
  1. `.claude/settings.json` allows `mcp__Supabase__apply_migration` and `mcp__Supabase__execute_sql`; no secrets in it.
- **Tests (write first):** none (configuration); `npm run verify` checks formatting and the secret scan.
- **Definition of Done:** §14.7

### BJ-461 · Gender-neutral wording in the ro, pl, cs, el and hu texts

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-429, BJ-433, BJ-437, BJ-441
- **Requirements:** PRD §6
- **Labels:** i18n · **Track:** APP
- **Description:** As a player of any gender, I want texts that address me and others without a male form. The owner asked (2026-12-12) for short, clear gender-independent wording.
- **Acceptance criteria:**
  1. No text addressed to the player uses a gendered past tense or adjective (cs "napsal", "hrál"; pl "grałeś"; ro "singur"; el "απλός παίκτης").
  2. Push fallbacks for an unknown nickname are "someone" (Cineva, Ktoś, Někdo, Κάποιος, Valaki), and friend-request pushes say "sent you a friend request".
  3. Hungarian counts use "{n}/{total}" instead of the "a(z)" article workaround.
- **Tests (write first):** the push test expects the new Romanian friend-request text; the i18n check keeps all languages' keys and placeholders equal.
- **Definition of Done:** §14.7

### BJ-462 · Android hint: turn off "Manage app if unused" so notifications keep working

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-452, BJ-453, BJ-454
- **Requirements:** FR-100, FR-101
- **Labels:** push, android · **Track:** APP
- **Description:** As an Android player who turned notifications on, I want to be told that Android's "Manage app if unused" stops the notifications of an app I have not opened for a while, with a picture of the switch and a button to the app settings. Asked by the owner (2026-12-12) with a screenshot; the setting must be off, not on.
- **Acceptance criteria:**
  1. Home shows the banner on Android only, while a reminder, the friend reminder or invite pushes are on.
  2. It shows the cropped screenshot of the switch (no notification, no package name), and "Open settings" opens the app's system settings.
  3. Closing it is remembered on the device (`unusedAppHintDismissed`, not synced).
- **Tests (write first):** hidden without notifications and on iOS; opens the settings; stays closed after ✕.
- **Definition of Done:** §14.7

### BJ-463 · "Cards" answer layout: one category at a time, swipe up or down

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-174, BJ-451
- **Requirements:** FR-031, FR-110
- **Labels:** app, ux · **Track:** APP
- **Description:** As a player on a phone, I want to see one category at a time with the field already in focus and move on with "Nästa" or a swipe, so I type without hunting for fields. A friend of the owner proposed it; the owner asked for swipes up and down, the current category on top between its neighbours (each with a tick when filled) and a side menu for a quick jump (2026-12-12). The list stays the default; the player chooses in Settings.
- **Acceptance criteria:**
  1. Settings → "Answer layout": List (default) or Cards; device-local, not synced.
  2. Cards in rooms, solo and the daily challenge: one input, focused at once and kept mounted, so the keyboard stays open; on top the current category with its neighbours left and right, each with ✓ when filled; a menu on the right lists every category with ✓ / ○ and jumps on a tap.
  3. Swipe up = next category, swipe down = previous one; "Nästa" on the keyboard goes to the next empty category and closes the keyboard when all are filled; "Nästa fält", STOPP and Klar work as in the list.
  4. Texts in all seven languages; screen-reader labels say filled or empty; targets ≥ 48 dp.
- **Tests (write first):** swipe step, neighbours and ticks, menu jump, the cards round in rooms and timed modes, the setting.
- **Definition of Done:** §14.7

### BJ-464 · Intro: choose the answer layout

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-133, BJ-463
- **Requirements:** FR-001, FR-110
- **Labels:** app, onboarding · **Track:** APP
- **Description:** As a new player, I want to learn in the intro that there are two answer layouts and pick one, so I start with the one I like (owner request 2026-12-12). FR-001 allows at most three intro cards, so the choice sits on the first card ("One letter. Eight categories.") instead of a fourth card.
- **Acceptance criteria:**
  1. The first intro card shows "How do you want to write?" with List (default) and Cards and a line saying it can be changed in Settings.
  2. The choice is the same setting as in Settings (`answerLayout`); skipping the intro keeps List.
  3. Texts in all seven languages.
- **Tests (write first):** the choice on the first card sets the layout; it is not on the other cards.
- **Definition of Done:** §14.7

### BJ-465 · Android build 0.1.5 (5) with the new countries and the cards layout

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-459, BJ-461, BJ-462, BJ-463, BJ-464
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with Poland, Czechia, Greece and Hungary, the season-name fix, the gender-neutral texts, the "Manage app if unused" hint and the cards layout, so I can test them on two phones (owner request 2026-12-12).
- **Acceptance criteria:**
  1. `version` is 0.1.5 and `android.versionCode` is 5 (BJ-456 rule), so Play accepts the upload after 0.1.4 (4).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-466 · Cards layout as a vertical carousel of pastel cards

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-463
- **Requirements:** FR-031, NFR-ACC-2
- **Labels:** app, ux · **Track:** APP
- **Description:** As a player using the cards layout, I want it minimal and pleasant: one big pastel card I write on, the neighbouring cards peeking above and below, a swipe up or down anywhere on the screen to move, and the side menu for a quick jump. The owner found the 0.1.5 cards plain, validated a mock (2026-12-13): no category row on top, no "Nästa fält" button, a colour per category.
- **Acceptance criteria:**
  1. One pastel card per category (8 pastels in `tokens.json`, light and dark, repeating): the category and ✓ in its head, "n / total" in its corner, the answer in large centred type on an underline, "↑ Swipe ↓" at its foot. Text and hints on every pastel pass the contrast pairs (NFR-ACC-2).
  2. The previous and next cards peek above and below in their colours; a tap on one moves there. The card slides in from the side it came from; only a fade with reduced motion.
  3. A swipe up anywhere on the screen = next category, down = previous; a touch that starts in the side menu scrolls the menu instead. The menu shows each category with its colour dot and ✓, the current one outlined, and jumps on a tap.
  4. No "Nästa fält" button in this layout; STOPP / Klar stays, full width.
- **Tests (write first):** swipe step, pastel per position, peeks and their taps, menu jump and its own scrolling, no "Nästa fält", the cards rounds in rooms and timed modes, contrast pairs.
- **Definition of Done:** §14.7

### BJ-467 · Smaller free rooms: 6 players and 1 custom category

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-150, BJ-202
- **Requirements:** FR-020, FR-121, FR-124
- **Labels:** monetisation, db, app · **Track:** DB
- **Description:** As the owner, I want free rooms to be a taste of the game so that Pro is worth buying (owner decision 2026-12-13): a free host opens rooms of up to 6 players (was 10) with 1 custom category (was 3). Pro keeps 50 players and unlimited custom categories.
- **Acceptance criteria:**
  1. game-core `FREE_MAX_PLAYERS = 6` and `FREE_CUSTOM_CATEGORY_LIMIT = 1`; the shared settings vectors run against both game-core and `bj.check_settings`; new rooms default to 6 players.
  2. The server refuses 7+ players (`pro_required`) and a 2nd custom category (`custom_category_limit` with `limit: 1`) for a free host.
  3. Existing rooms keep what they have: a room opened at 10 (or handed over by a Pro host) keeps its size, only raising it needs Pro; unchanged categories stay (OQ-19). The app's settings screen agrees.
  4. All limit texts in the 7 languages say 1 custom category in the singular; the room-full note says "Rummet är fullt (6). Med Pro: upp till 50." only outside play (FR-124).
  5. PRD §8.2, FR-020, FR-121, FR-124 and docs/API.md updated.
- **Tests (write first):** settings vectors (7 players, 1 and 2 custom categories, kept size), create/update room SQL tests, custom category picker, create-room and lobby screens.
- **Definition of Done:** §14.7

### BJ-468 · Pass-and-play: 2 players free, 3–8 with Pro

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-219, BJ-263
- **Requirements:** FR-077, FR-121, FR-124
- **Labels:** monetisation, app · **Track:** APP
- **Description:** As the owner, I want pass-and-play to be part of Pro (owner decision 2026-12-13): free players can play two on one phone; 3–8 players need Pro.
- **Acceptance criteria:**
  1. Free: the player stepper stops at 2; Pro: 2–8. Names kept from a Pro game are cut to 2 if Pro is gone.
  2. A free player at 2 sees the calm inline note "Utan Pro: 2 spelare på samma telefon. Med Pro: upp till 8." with "Läs mer" to the store (never a modal; not shown to Pro); `limit_hit` with `pass_players` is tracked. The setup screen is not play (FR-124).
  3. Texts in all 7 languages; PRD FR-077, FR-121 and §8.2 updated. Client-only: nothing of pass-and-play reaches the server.
- **Tests (write first):** free stepper and note, Pro without note, upsell screen list.
- **Definition of Done:** §14.7

### BJ-469 · Store tile on Home with a golden aura

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-140
- **Requirements:** FR-010, FR-124, NFR-ACC-4
- **Labels:** monetisation, app, ux · **Track:** APP
- **Description:** As the owner, I want the store tile to catch the eye so players notice they can buy something there (owner chose variant A from a mock, 2026-12-13).
- **Acceptance criteria:**
  1. Without Pro, the Home store tile has a golden aura (`accent` border and glow) breathing once every 3 s, and "✦" before its title; the button's accessible name stays plain.
  2. Reduced motion keeps the aura still (NFR-ACC-4); Pro players see the plain tile.
  3. Home only; nothing changes in play, validation or on the podium (FR-124).
- **Tests (write first):** aura and ✦ without Pro with the pulse running, still with reduced motion, plain for Pro.
- **Definition of Done:** §14.7

### BJ-470 · Pro benefits carousel when the app opens

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-260, BJ-467, BJ-468
- **Requirements:** FR-121, FR-124, NFR-ACC-4
- **Labels:** monetisation, app, ux · **Track:** APP
- **Description:** As the owner, I want players without Pro to see what Pro gives when they open the app, one benefit per card like the intro (owner request 2026-12-13).
- **Acceptance criteria:**
  1. A modal carousel on Home with one pastel card per benefit: 50-player rooms (free 6), pass-and-play 3–8 (free 2), unlimited custom categories (free 1), saved lists, statistics per category, seasons forever, Pro badge. "Nästa" moves on; the last card says "Ta Pro – {store price}" (or "Ta Pro" without a price) and opens the store; "Inte nu" and ✕ close it.
  2. Shown at most once per launch, only when the launch opened on Home (not from an invite or deep link, a tapped notification, or onboarding), to a 13+ player whose entitlements are known and who has no Pro; never in the browser game. Frequency is one constant (OQ-251).
  3. Never in play, validation or on the podium (FR-124 updated); reduced motion only fades; texts in 7 languages; `store_viewed` gains source `promo`.
- **Tests (write first):** carousel walk and CTA with price, without price, close buttons, launch rules (route, link, notification, once), Home shows it for 13+ free and never for Pro, unknown entitlements or under-13.
- **Definition of Done:** §14.7

### BJ-471 · Name the reason when Google sign-in fails on Android

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-450
- **Requirements:** FR-004
- **Labels:** account, app · **Track:** APP
- **Description:** The owner gets only "Nu s-a putut conecta la Google" on Android (2026-12-13). Supabase's auth log shows no Google request at all, so the native account picker fails before Supabase; the app hid Google's reason, so the cause (usually `DEVELOPER_ERROR`: package or signing-key SHA-1 not on the Android OAuth client, or that client in another Google Cloud project than the Web client) could not be seen.
- **Acceptance criteria:**
  1. A native failure shows its code (or a short message): "Nu s-a putut conecta la Google (DEVELOPER_ERROR). Încearcă din nou." in all 7 languages.
  2. A closed picker is still "Anulat."; Supabase-side failures keep their messages.
- **Tests (write first):** toast with a Google code, toast with a message only.
- **Definition of Done:** §14.7

### BJ-472 · Daily challenge: resume or say "used" instead of refusing every answer

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-405
- **Requirements:** FR-070, FR-071
- **Labels:** daily, app, db · **Track:** DB + APP
- **Description:** The owner gets "Timpul s-a terminat înainte să ajungă răspunsurile" on every submit (2026-12-13). The server had recorded today's start hours earlier (one attempt a day, BJ-405), but the app had lost its local draft, so it offered Start again, ran a fresh local 90 s and every answer arrived `too_late`.
- **Acceptance criteria:**
  1. `get_daily` returns `startedAt` and `secondsLeft` (by the server's clock) while today's attempt is started and not played; additive, older apps ignore them.
  2. The app resumes a started attempt with the seconds the server has left (also after Start), so a phone clock that is off does not matter.
  3. An attempt whose time ran out shows "Ai început deja provocarea de azi și timpul s-a terminat…" in all 7 languages, with no Start button.
- **Tests (write first):** SQL: startedAt/secondsLeft before start, at start, kept on a later start, gone once played. App: used state, resume from another phone, Start with server seconds, Start on a used day.
- **Definition of Done:** §14.7

### BJ-473 · Android build 0.1.6 (6) with the daily fix and the Google error code

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-466, BJ-467, BJ-468, BJ-469, BJ-470, BJ-471, BJ-472
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with the daily-challenge fix (BJ-472), Google's error code on a failed sign-in (BJ-471) and BJ-466–470, so I can find why Google sign-in fails on the phone (owner request 2026-12-13).
- **Acceptance criteria:**
  1. `version` is 0.1.6 and `android.versionCode` is 6 (BJ-456 rule), so Play accepts the upload after 0.1.5 (5).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-474 · Pro benefits as swipeable flash cards with one "Vreau Pro" button

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-470
- **Requirements:** FR-121, FR-124
- **Labels:** monetisation, app · **Track:** APP
- **Description:** The owner wants the Pro carousel to be swiped left and right instead of a "Nästa" button, to look more appealing (flash cards with icons), and to have "Vreau Pro" as the only button besides "Nu acum" (owner request 2026-12-14).
- **Acceptance criteria:**
  1. All 7 benefits are pastel flash cards in a horizontal, snapping list; the next card peeks in; the icon sits in a round badge; dots show the card ("Benefit n of 7") and a hint says "Swipe to see more".
  2. "Jag vill ha Pro – price" / "Vreau Pro – price" (no price: "Vreau Pro") is the only button, on every card, and opens the store; "Inte nu" (and Android's back) closes. No "Nästa", no ✕.
  3. Screen readers step the cards with the dots' adjustable control.
- **Tests (write first):** every card is shown with no Next button; a swipe and the adjustable control move the dots; the CTA is the only button and opens the store; no price; "Inte nu" closes.
- **Definition of Done:** §14.7

### BJ-475 · Answer cards after the owner's mock-up: pastel screen, dot rail, review list

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-463, BJ-466
- **Requirements:** FR-030, FR-031
- **Labels:** answering, app · **Track:** APP
- **Description:** The owner shared a vertical-scroll mock-up and approved a Kubi-coloured version of it (2026-12-14): one category per screen on its pastel, the letter large behind it, a dot rail with ticks, a shake for a wrong letter and a review list with edit buttons. Applies to rooms, solo, the daily challenge and pass-and-play in the cards layout.
- **Acceptance criteria:**
  1. The screen takes the category's pastel; the letter is drawn large and faint; the category in capitals with "n av total"; "⌄" and swipes move between categories.
  2. The dot rail: gold = here, ✓ green = answered; tap jumps; hold or slide shows "category · state" and jumps on release; screen readers activate the dots.
  3. "Nästa" with a wrong first letter shakes once with a warning haptic; the next "Nästa" moves on (FR-031 stays soft).
  4. "Dina svar", or "Nästa" with every category filled, opens the review list with ✎ back to each category. Solo and daily send from it; their Klar opens it first. Rooms keep STOPP and the clock.
- **Tests (write first):** deck (position, ghost letter, rail tap/slide/hold/cancel/a11y, ⌄, review list with and without send, shake); solo/daily (Klar → list → send, shake once); room (list after the last field, ✎ back, shake once, STOPP still shown).
- **Definition of Done:** §14.7

### BJ-476 · Android build 0.1.7 (7) with the Pro flash cards and the new answer cards

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-474, BJ-475
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with the swipeable Pro flash cards (BJ-474) and the answer cards after my mock-up (BJ-475), so I can try them on the phone (owner request 2026-12-14).
- **Acceptance criteria:**
  1. `version` is 0.1.7 and `android.versionCode` is 7 (BJ-456 rule), so Play accepts the upload after 0.1.6 (6).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-477 · Google sign-in falls back to the browser when Android refuses the app signature

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-450, BJ-471
- **Requirements:** FR-004
- **Labels:** account, app · **Track:** APP
- **Description:** On the owner's phone the account picker fails with code 10 (`DEVELOPER_ERROR`) while the web sign-in works (2026-12-14). The OAuth clients live in one Google Cloud project and Firebase in another; moving the fingerprints is blocked for 30 days because deleted OAuth clients keep them reserved. The browser round trip (BJ-447) needs no app signature, so the app falls back to it.
- **Acceptance criteria:**
  1. When the native picker fails with `DEVELOPER_ERROR` or code 10, linking and signing in open the browser flow instead of an error toast.
  2. Every other native failure still shows its code (BJ-471); a closed picker is still "Avbrutet".
- **Tests (write first):** link and sign-in fall back on `DEVELOPER_ERROR`, `'10'` and `10`; another code still shows the toast.
- **Definition of Done:** §14.7

### BJ-478 · Android build 0.1.8 (8) with Firebase in the OAuth project and the browser fallback

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-477
- **Requirements:** PROD-2, FR-004
- **Labels:** release · **Track:** APP
- **Description:** The owner added Firebase to the Google Cloud project that holds the OAuth clients and replaced the `GOOGLE_SERVICES_JSON` secret (2026-12-14), so Android sign-in and Firebase share one project, like Nearlife. This build carries the new config and the browser fallback (BJ-477).
- **Acceptance criteria:**
  1. `version` is 0.1.8 and `android.versionCode` is 8 (BJ-456 rule).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-479 · Android Google sign-in goes straight to the browser

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-477, BJ-478
- **Requirements:** FR-004
- **Labels:** account, app · **Track:** APP
- **Description:** With build 0.1.8 and every Google piece in one project, the native picker still fails with code 10 on the owner's phone; only the BJ-477 fallback works. The owner chose the browser round trip as the only path for now (2026-12-15, OQ-73), so players no longer see a failed picker before the browser opens.
- **Acceptance criteria:**
  1. On Android, linking and signing in with Google open the browser flow directly.
  2. One switch (`NATIVE_GOOGLE_SIGN_IN`) brings the picker back, with the BJ-477 fallback still in place.
- **Tests (write first):** the default path is the browser on every platform while the switch is off; the picker only on Android with the switch on.
- **Definition of Done:** §14.7

### BJ-480 · Alone in the lobby, the host can practise solo while waiting

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-218
- **Requirements:** FR-023
- **Labels:** onboarding, app · **Track:** APP
- **Description:** First-time feedback (2026-12-15): a new player created a room, read "you need at least 2" and stopped, not knowing solo practice exists. Alone in the lobby, the host now gets a way to play straight away while the room stays open.
- **Acceptance criteria:**
  1. Alone in the lobby, under the invite prompt, a line says the player can practise solo while the room stays open, with a button that opens solo practice.
  2. With two or more players the button is gone.
- **Tests (write first):** alone → text and button, the button opens `/solo`; two players → no button.
- **Definition of Done:** §14.7

### BJ-481 · Home sends a new player to a solo round first

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-140, BJ-218
- **Requirements:** FR-010
- **Labels:** onboarding, app · **Track:** APP
- **Description:** First-time feedback (2026-12-15): a new player did not know where to start and went for a room, which needs two players. Home now points a new player to a short solo round first. A device-local progress store counts finished games; later tips (BJ-483) use it too.
- **Acceptance criteria:**
  1. Until the first finished game, Home shows "Första gången här?" above the daily card; tapping it opens solo practice.
  2. A finished solo round, pass-and-play game, daily attempt (not an earlier result) or room game counts once.
  3. Players from older builds who have a solo best, a daily result or a recent room do not see the card.
- **Tests (write first):** card shown and opens `/solo`; gone after a finished game or with a solo best; each mode counts its finished game; a recent room or daily result means "has played".
- **Definition of Done:** §14.7

### BJ-482 · The intro explains the game with a worked example

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-133
- **Requirements:** FR-001
- **Labels:** onboarding, app · **Track:** APP
- **Description:** First-time feedback (2026-12-15): "write one word per category" did not explain the game. The intro now shows a worked example and says how you can play, still in at most three cards.
- **Acceptance criteria:**
  1. The first card shows an example box ("Exempel med bokstaven B": Land Belgien, Stad Borås, Djur Björn, Frukt Banan), with words in each UI language; the letter tile shows the example letter.
  2. The third card adds "play on your own, against the computer, or with friends in a room (2 players or more)".
- **Tests (write first):** the example rows have readable labels; the third card shows the ways to play.
- **Definition of Done:** §14.7

### BJ-483 · List or Cards is explained with pictures after the first game, not asked in the intro

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-464, BJ-474, BJ-481
- **Requirements:** FR-001
- **Labels:** onboarding, app · **Track:** APP
- **Description:** First-time feedback (2026-12-15): the intro asked "List or Cards?" before the player had seen a round, so the choice meant nothing. List is now the default and the intro no longer asks. After the first finished game, Home shows once two flash cards (List, Cards) with a small picture each, in the same carousel as the Pro benefits (owner request: "with visual examples").
- **Acceptance criteria:**
  1. The intro has no layout choice; new players start with List.
  2. After the first finished game Home shows the tip once: a card per layout with a picture, "Just nu: {layout}", "Testa {other}" (switches) and "Behåll {current}".
  3. The Pro cards do not open on the same launch while the tip is due; the tip waits while the Pro cards are open.
  4. The carousel is one shared component for the Pro benefits and the tip.
- **Tests (write first):** hidden before a game; both cards with pictures; "Testa Kort" switches and the tip is gone for good; "Behåll" keeps; a cards player is offered the list; Home shows the tip, not the Pro cards, after the first game; the intro has no layout radio.
- **Definition of Done:** §14.7

### BJ-484 · How to play inside the app, with the game's words explained

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-377
- **Requirements:** FR-110, FR-113
- **Labels:** onboarding, app · **Track:** APP
- **Description:** First-time feedback (2026-12-15): the settings used words nobody had explained (round, daily challenge, streak), and "How to play" only replayed the intro. A screen in the app now explains the rules, the points, the ways to play and the game's words.
- **Acceptance criteria:**
  1. "Så spelar du" opens a screen with the game, the points, the ways to play (named as on Home) and a glossary: round, category, STOP, review, streak, host, room code, List / Cards.
  2. It is the first row in Settings, the row in Om appen and a button in the in-game rules.
- **Tests (write first):** the screen shows rules, points, ways and terms; Settings, Om appen and the game menu open it.
- **Definition of Done:** §14.7

### BJ-485 · Example words with a Google search for a missed category

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-216, BJ-218, BJ-219, BJ-213, BJ-211
- **Requirements:** FR-074
- **Labels:** results, app · **Track:** APP
- **Description:** Owner request (2026-12-16, after first-time feedback): when a player did not know a word, show two or three examples, each with a Google search for the word in the game country's language (e.g. "zarzăr română"), so a miss teaches something.
- **Acceptance criteria:**
  1. Under a missed category (empty or not valid) up to three words from the country's word list that start with the letter, labelled "Du kunde ha skrivit:".
  2. Each word opens `google.com/search?q=<word> <language>&safe=active` in the system browser; the language is named in its own language (svenska, română, polski, čeština, ελληνικά, magyar).
  3. Shown in solo results, against bots and pass-and-play (when anyone missed), the daily results and my own detail in a room's round results; not in another player's detail.
  4. A category without a word list, or a letter without words, shows nothing.
- **Tests (write first):** words start with the letter and keep the country's letters; no list → none; the URL; each screen shows the links only for misses; pressing a link opens the search.
- **Definition of Done:** §14.7

### BJ-486 · Android build 0.1.9 (9) with the first-time improvements and example words

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-479, BJ-480, BJ-481, BJ-482, BJ-483, BJ-484, BJ-485
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with the first-time improvements (BJ-480 to BJ-484), the example words for missed categories (BJ-485) and the browser-only Google sign-in (BJ-479), so the tester who gave the feedback can try them (owner request 2026-12-16).
- **Acceptance criteria:**
  1. `version` is 0.1.9 and `android.versionCode` is 9 (BJ-456 rule).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-487 · Cards layout stays readable with the keyboard open

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-463, BJ-466, BJ-475
- **Requirements:** NFR-ACC-1
- **Labels:** app, layout · **Track:** APP
- **Description:** As a player using the cards layout, I want the category, its position, the input and the buttons to stay readable when the keyboard opens. On the owner's phone (2026-12-17) the card stayed centred in the little room left, so the category name ran over the letter tile and the input slid under "⌄" and "Dina svar".
- **Acceptance criteria:**
  1. The card sits in a scroll view: centred while the keyboard is closed, at the top while it is open, so it never spills over the letter row or the buttons.
  2. While the keyboard is open the category name keeps to one line, and "⌄", "Dina svar" and the solo/daily "x/N ifyllda" are hidden. They return when it closes.
  3. Swipes, the dot rail and the keyboard's "Nästa" keep working.
- **Tests (write first):** `useKeyboardVisible` follows keyboardDidShow/Hide and unsubscribes; CategoryDeck hides its buttons with the keyboard open and shows them again; TimedAnswerScreen hides the count with the keyboard open in cards.
- **Definition of Done:** §14.7

### BJ-488 · Evening friend reminder on by default, permission asked once

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-453
- **Requirements:** FR-100
- **Labels:** app, notifications · **Track:** APP
- **Description:** As the owner, I want the evening "play with friends" reminder on by default (owner request 2026-12-17), so players get a nudge to start a room on Friday and Sunday evenings without having to find the setting.
- **Acceptance criteria:**
  1. `friendReminder` defaults to on for a new install. A value already stored on a device is kept (OQ-253).
  2. The OS notification permission is asked once, on Home after the first finished game. A "no" turns the friend reminder off. Turning every notification off means the app never asks.
  3. The "Manage app if unused" hint counts the default friend reminder only after the permission was asked.
  4. The daily reminder and invite pushes stay opt-in.
- **Tests (write first):** `askNotificationsOnce` (asks once, a yes keeps it on, a no turns it off, no ask when off); Home asks after the first finished game and not before; the UnusedAppBanner rule.
- **Definition of Done:** §14.7

### BJ-489 · Every notification on by default

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-488, BJ-240, BJ-241
- **Requirements:** FR-100, FR-101
- **Labels:** app, notifications, privacy · **Track:** APP
- **Description:** As the owner, I want every notification on by default (owner request 2026-12-17: "Notificările trebuie să fie on by default"): the daily challenge reminder, the evening friend reminder and room invites from friends.
- **Acceptance criteria:**
  1. `reminderEnabled`, `friendReminder` and `invitePush` default to on. An install from before this story (no stored `notificationsAsked`) gets them on once; after that the player's choice is kept (OQ-253).
  2. The OS permission is asked once, on Home after the first finished game. A "no" turns all three off. A "yes" registers the device for invite pushes; if that fails, only invite pushes turn off.
  3. Turning a notification on in Settings counts as asked. The "Manage app if unused" hint shows only after the ask.
  4. The privacy pages (7 languages) and `docs/PRIVACY.md` say a push token is stored once notifications are allowed and how to switch it off.
- **Tests (write first):** `askNotificationsOnce` (yes, no, invite registration failing, everything off); the settings defaults and the one-time migration; Home asks after the first finished game; UnusedAppBanner waits for the ask.
- **Definition of Done:** §14.7

### BJ-490 · Android build 0.1.10 (10) with the cards keyboard fix and notifications on by default

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-487, BJ-488, BJ-489
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with the cards layout fix for the open keyboard (BJ-487) and notifications on by default (BJ-488, BJ-489) (owner request 2026-12-17).
- **Acceptance criteria:**
  1. `version` is 0.1.10 and `android.versionCode` is 10 (BJ-456 rule).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

### BJ-491 · Pro benefits carousel less often: growing gaps, not before the first game

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-470, BJ-483
- **Requirements:** FR-124
- **Labels:** app, pro · **Track:** APP
- **Description:** As a player who does not want Pro, I don't want the Pro benefits carousel on every app open (owner 2026-12-17: "Nu crezi că enervează userii care nu vor?").
- **Acceptance criteria:**
  1. Never before the first finished game.
  2. After each showing the next waits longer: 3, then 7, then 14, then every 30 days (`PRO_PROMO_GAPS_DAYS`). A device from before this story counts as shown once.
  3. The other BJ-470 rules stay: once per launch, only on a launch that opens on Home, never for Pro, under-13 or the browser; the layout tip goes first.
- **Tests (write first):** `promoDue` gaps; Home shows nothing before the first game or inside the gap, counts the showings.
- **Definition of Done:** §14.7

### BJ-492 · Android build 0.1.11 (11) with the Pro carousel shown less often

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-456, BJ-491
- **Requirements:** PROD-2
- **Labels:** release · **Track:** APP
- **Description:** As the owner, I want an internal-testing build with the Pro carousel shown less often (BJ-491) (owner request 2026-12-17).
- **Acceptance criteria:**
  1. `version` is 0.1.11 and `android.versionCode` is 11 (BJ-456 rule).
  2. The Android release workflow builds a signed AAB from this commit.
- **Tests (write first):** `check:android` accepts the config (version follows the build number).
- **Definition of Done:** §14.7

## BJ-E21 · Kubi Club (later version)

> Goal: recurring revenue from returning players through a subscription that adds fresh value every month. Not in the current release (owner decision 2026-12-05); Pro stays a one-time purchase for hosts.

### BJ-340 · Club model decision: ADR + PRD update (29 kr/month, 199 kr/year; Pro stays one-time)

- **Type:** Story · **Priority:** Medium · **Phase:** 2 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-301
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** monetisation, docs · **Track:** DOCS
- **Description:** As the owner, I want the subscription model written down before it is built, so prices, entitlements and promises are consistent.
- **Acceptance criteria:**
  1. An ADR describes the two layers (Pro one-time for hosts, Club subscription for returning players), what Club includes, and the store / RevenueCat products.
  2. PRD §8.3 and FR-120 are updated; server entitlements gain an expiry for subscriptions.
- **Tests (write first):** Docs checks (links, backlog traceability).
- **Definition of Done:** §14.7

### BJ-341 · Club: monthly themed category drop

- **Type:** Story · **Priority:** Medium · **Phase:** 2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-340
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** monetisation, content · **Track:** CONTENT+DB+APP
- **Description:** As a Club member, I want a new themed pack every month, so the game stays fresh.
- **Acceptance criteria:**
  1. A new pack goes live on the 1st of each month for Club members; non-members see a preview.
  2. Packs pass the profanity filter and have dictionaries.
- **Tests (write first):** Entitlement tests for active and expired Club; content vector tests.
- **Definition of Done:** §14.7

### BJ-342 · Club: daily-challenge leagues and seasons (Bronze → Diamond)

- **Type:** Story · **Priority:** Medium · **Phase:** 2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-340, BJ-214
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** monetisation, daily · **Track:** DB+APP
- **Description:** As a Club member, I want to climb a league each season, so I have a reason to come back daily.
- **Acceptance criteria:**
  1. Seasons reset ranks; promotion and relegation are computed server-side.
  2. Free players keep the normal daily leaderboard.
- **Tests (write first):** SQL tests for promotion, relegation and season reset.
- **Definition of Done:** §14.7

### BJ-343 · Club: private friend and office leagues

- **Type:** Story · **Priority:** Medium · **Phase:** 2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-342
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** monetisation, social · **Track:** DB+APP
- **Description:** As a group of friends or colleagues, we want our own league, so we compete with people we know.
- **Acceptance criteria:**
  1. A member creates a league with an invite code; members see a weekly table.
  2. Leagues respect blocks and the moderation rules.
- **Tests (write first):** SQL and app tests for create, join, leave and the weekly table.
- **Definition of Done:** §14.7

### BJ-344 · Club: streak shield, extended stats and the yearly "Wrapped"

- **Type:** Story · **Priority:** Medium · **Phase:** 2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-340, BJ-272
- **Requirements:** — (owner decision, docs/OPEN-QUESTIONS.md OQ-62)
- **Labels:** monetisation, stats · **Track:** DB+APP
- **Description:** As a Club member, I want my streak protected and a shareable year in review, so my progress feels valued.
- **Acceptance criteria:**
  1. Two streak shields per month; a missed day uses one automatically.
  2. A December "Wrapped" summary is shareable and reveals no other player’s answers or nicknames.
- **Tests (write first):** Streak and Wrapped tests (server-side numbers, share text contents).
- **Definition of Done:** §14.7

### BJ-347 · Health and usage jobs work with the new `sb_secret_` keys

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-313, BJ-320
- **Requirements:** NFR-COST-2, NFR-OBS-3
- **Labels:** ops · **Track:** DOCS
- **Description:** As the owner, I want the usage and health jobs to accept the dashboard's new secret key, so I do not depend on the legacy JWT keys that Supabase retires in 2027.
- **Acceptance criteria:**
  1. `scripts/check-usage.mjs` and `scripts/health-summary.mjs` send the key only in the `apikey` header; an `sb_secret_` key in `Authorization: Bearer` is rejected because it is not a JWT.
- **Tests (write first):** `check-usage` unit test asserts the exact headers.
- **Definition of Done:** §14.7

### BJ-348 · Controller identity on the privacy pages

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-120
- **Requirements:** LEG-1
- **Labels:** legal, docs · **Track:** DOCS
- **Description:** As a player, I want to know who is responsible for my data, so I can contact them (GDPR art. 13). The owner is a sole trader and does not want the personal identity number or street address published (OQ-68).
- **Acceptance criteria:**
  1. `web/integritet.html`, `web/privacy.html` and `docs/PRIVACY.md` name the controller (name, sole trader, town) and the contact e-mail; no personal identity number and no street address appear in the repository.
- **Tests (write first):** `check-docs` fails while a `[fylls i före lansering]` placeholder or a personal identity number pattern remains in `web/`.
- **Definition of Done:** §14.7

### BJ-349 · Friends leaderboard opt-in in settings

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-214
- **Requirements:** FR-072
- **Labels:** daily, privacy · **Track:** CORE+DB+APP
- **Description:** As a player, I want to opt in to a friends leaderboard on the daily challenge, so I can compare with people I have played with (owner decision, OQ-54).
- **Acceptance criteria:**
  1. `ProfileSettings` gains `friendsLeaderboard?: boolean` (protocol bump); `update_profile` accepts it; default is off.
  2. Settings shows a switch with a short explanation; turning it off removes the player from friends lists.
- **Tests (write first):** protocol schema test, SQL test that `update_profile` stores the flag and opt-out deletes pairs, a settings screen test.
- **Definition of Done:** §14.7

### BJ-350 · The secret key can call the API (pre-request hook grant)

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-304
- **Requirements:** NFR-OBS-3, FR-120
- **Labels:** backend, ops · **Track:** DB
- **Description:** As the operator, I want requests made with the secret key to work, so the usage and health jobs and the RevenueCat webhook can reach the database.
- **Acceptance criteria:**
  1. `service_role` may execute `bj.pre_request()`; `anon` still may not.
- **Tests (write first):** `app-config.test.ts` calls the hook as `service_role`.
- **Definition of Done:** §14.7

### BJ-352 · Admin ban test no longer depends on the wall clock

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-235
- **Requirements:** NFR-MAINT-3
- **Labels:** tests · **Track:** DB
- **Description:** As a developer, I want the SQL suite to pass on any date, so `verify` is not red after 2026-12-08.
- **Acceptance criteria:**
  1. `admin.test.ts` unbans at the frozen test clock instead of `now()`.
- **Tests (write first):** the existing ban test, run after the frozen date.
- **Definition of Done:** §14.7

### BJ-353 · SonarCloud ignores translation and content tables for duplication

- **Type:** Chore · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-102
- **Requirements:** NFR-MAINT-6
- **Labels:** ci · **Track:** DOCS
- **Description:** As a developer, I want the quality gate to judge code, not translation tables, so adding a language does not fail on "duplication" (PR #1: 23.9 %, all in `app/src/i18n`).
- **Acceptance criteria:**
  1. `.sonarcloud.properties` excludes the i18n dictionaries and content data from copy-paste detection.
- **Tests (write first):** the SonarCloud gate on the next pull request.
- **Definition of Done:** §14.7

### BJ-367 · Club previews stay hidden until Club can be bought

- **Type:** Bug · **Priority:** High · **Phase:** v2 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-341
- **Requirements:** FR-124
- **Labels:** club, store · **Track:** APP
- **Description:** As the owner, I want nothing in the app to advertise Kubi Club before it exists as a product, so players are not shown a locked pack they cannot buy and the published terms ("no subscription") stay true. BJ-341 showed the live monthly drop as a locked group in the category picker to every Swedish player, with the note "Ingår i Kubi Club", although Club is not in the current release (epic note, owner decision 2026-12-05) and its store set-up is open (BJ-301). Found by the review of BJ-341.
- **Acceptance criteria:**
  1. A client flag `club` (default off, read from `get_app_config` like the other flags) decides whether locked Club drops are listed in the category picker.
  2. With the flag off, a player who does not own a drop sees no Club group, badge or note; a player who owns one still sees and can pick it.
  3. A selected drop category the host does not own is still reported as locked (BJ-205), flag on or off.
  4. No database change: a missing flag counts as off.
- **Tests (write first):** Component tests of the picker with the flag off and on; a unit test of the group filter.
- **Definition of Done:** §14.7

### BJ-368 · The friend-league entry stays hidden until Club can be bought

- **Type:** Bug · **Priority:** High · **Phase:** v2 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-343, BJ-367
- **Requirements:** FR-124
- **Labels:** club, daily · **Track:** APP
- **Description:** As the owner, I want the "Ligor med vänner" button to appear only once Club exists as a product, as for the Club drops in BJ-367. BJ-343 showed it on the daily leaderboard to every player, but only a Club member can create a league, so before Club is on sale the screen could only ever be empty.
- **Acceptance criteria:**
  1. The button shows for Club members, or for everyone when the `club` flag is on (default off).
  2. The server is unchanged: joining with a code still works for anyone once a league exists.
- **Tests (write first):** Component tests of the daily leaderboard with the flag off, the flag on and as a Club member.
- **Definition of Done:** §14.7

### BJ-369 · The app reads entitlements from a database without the Club migration

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-340
- **Requirements:** FR-121, FR-123, NFR-REL-6
- **Labels:** protocol, store · **Track:** APP
- **Description:** As a Pro owner, I want the app to know what I own whichever order the app and the database were updated in, so I am not silently put back on the free limits. Protocol 9 (BJ-340) made `club` and `clubExpiresAt` required in the `get_entitlements` answer, and the client rejects any answer that does not match exactly. The web client is deployed on every push while migrations are applied by hand, so a new client that meets a database without the Club migration fails every `get_entitlements` call; the store swallows the error and reports "owns nothing". Found by the review of BJ-340.
- **Acceptance criteria:**
  1. `callRpc('get_entitlements')` accepts the protocol 8 answer (`pro`, `packs`, `allPacks`) and returns it with `club: false` and `clubExpiresAt: null`.
  2. Fields the server does send are never overwritten, and an answer with an unknown key, a missing older field or a non-object is still `invalid_response` (NFR-SEC-9).
  3. No schema change, so no `PROTOCOL_VERSION` bump and no migration.
- **Tests (write first):** Unit tests of `callRpc` and of the entitlements store with the older answer. Not covered here: a build older than protocol 9 against a database that has the migration, which needs a server change (see `PROJECT_AUDIT_REPORT.md`, "Review of work after the audit").
- **Definition of Done:** §14.7

---

## BJ-E22 · România: the second market

> Goal: Kubi is fully playable in Romanian. Like switching a course in a language app, the **game country** (Sverige / România) changes the whole context: room language, letters, categories, dictionaries, daily challenge, leaderboards, seasons and packs. The **UI language** (Svenska / Română) is chosen separately on the first screen (BJ-351). Owner request 2026-12-09; rules in OQ-69, OQ-70.

### BJ-354 · Romanian rooms in the core rules and protocol 6

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-290, BJ-351
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, protocol · **Track:** CORE+DB
- **Description:** As a Romanian player, I want rooms played in Romanian, so letters and answers follow Romanian rules.
- **Acceptance criteria:**
  1. `ROOM_LANGUAGES` is `sv, ro`; the Romanian letter pool is the base Latin letters A–Z without K, Q, W, X, Y (OQ-69).
  2. Romanian answers compare without diacritics: ă, â → a, î → i, ș/ş → s, ț/ţ → t; Swedish keeps Å, Ä, Ö distinct.
  3. Protocol 6: `Lang` adds `ro`; `ProfileSettings.gameLanguage` (`sv`/`ro`) and `friendsLeaderboard`.
  4. The SQL mirror (`languages`, `language_folds`, `bj.normalize`) passes the same vectors for `ro`.
- **Tests (write first):** Romanian normalisation, first-letter and letter-draw vectors in TS and SQL; protocol snapshot.
- **Definition of Done:** §14.7

### BJ-355 · Romanian dictionaries (pipeline, bundles, SQL seed)

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-354, BJ-210
- **Requirements:** CNT-1, CNT-2, CNT-3, FR-162
- **Labels:** content · **Track:** CONTENT
- **Description:** As a Romanian player, I want common answers recognised automatically, so validation is fast and fair.
- **Acceptance criteria:**
  1. `pipeline/seed/ro` has curated lists and the Wikidata step fetches Romanian labels (CC0) for towns, countries, capitals, counties, rivers, animals, plants, fruit, vegetables, first names, jobs, colours, instruments and sports.
  2. Bundles `packages/content/dictionaries/ro/*.json` record source, licence, date and count; the size budget holds.
  3. Romanian categories in the library point at these dictionaries; `supabase/seed/dictionary_entries.sql` includes `ro`.
- **Tests (write first):** Pipeline tests for Romanian seeds, bundle metadata and parity with the SQL seed.
- **Definition of Done:** §14.7

### BJ-356 · Romanian rooms on the server

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-354, BJ-355
- **Requirements:** FR-162, FR-010
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a host, I want to create a room in Romanian, so everyone plays with Romanian categories and rules.
- **Acceptance criteria:**
  1. `create_room` and `update_room_settings` accept `language: "ro"` with categories from the Romanian library; Swedish library ids are rejected in a Romanian room and vice versa.
  2. Answers, duplicates, dictionary hits and the first-letter rule use the room language; chat masks Romanian profanity (a Romanian list, CC0 or self-authored).
  3. (Moved to BJ-361: the daily challenge per language.)
- **Tests (write first):** SQL tests for a full Romanian round, library parity and Romanian profanity (`tests/romanian-rooms.test.ts`).
- **Definition of Done:** §14.7

### BJ-357 · Romanian seasons and packs

- **Type:** Story · **Priority:** Medium · **Phase:** v2 · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-356
- **Requirements:** FR-122, FR-123
- **Labels:** content, monetisation · **Track:** CONTENT+DB
- **Description:** As a Romanian player, I want seasonal sets that fit Romania, so the calendar feels local.
- **Acceptance criteria:**
  1. Romanian seasonal sets (Mărțișor, Paște, 1 Decembrie, Crăciun) with Europe/Bucharest dates; Swedish seasons are not shown in Romania.
  2. Packs are per country; Romania launches with no paid packs and Pro works in every country (OQ-70).
- **Tests (write first):** Season date tests per country; pack catalogue per language.
- **Definition of Done:** §14.7

### BJ-358 · Game country context in the app (Sverige / România)

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-354
- **Requirements:** FR-162, FR-070
- **Labels:** app, i18n · **Track:** APP
- **Description:** As a player, I want to choose where I play, so Home, rooms, the daily challenge, seasons and the store follow that country.
- **Acceptance criteria:**
  1. A country switch (flag) on Home and in Settings sets `gameLanguage`; it syncs through the profile.
  2. After a switch, Kubi spins and stops on the country flag and says "Acum joci în România!" / "Nu spelar du i Rumänien!" in the UI language; with reduced motion the flag simply appears.
  3. New rooms use the game country; the category picker, daily challenge, leaderboard, season card and store show that country only.
  4. The first install suggests the country from the UI language; the intro says Kubi is played in several countries.
- **Tests (write first):** Store, Home, switch-animation (reduced motion) and daily screen tests for both countries.
- **Definition of Done:** §14.7

### BJ-359 · Joining a room from another country

- **Type:** Story · **Priority:** Medium · **Phase:** v2 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-358
- **Requirements:** FR-162
- **Labels:** app · **Track:** APP
- **Description:** As a player, I want to know when a room is in another language, so I am not surprised that my answers are checked in Romanian.
- **Acceptance criteria:**
  1. Join, lobby and answering show the room language (flag + name); a room in another language than the game country shows a short notice.
  2. Romanian answering screens remind that diacritics are optional.
- **Tests (write first):** Lobby and join tests with a Romanian room.
- **Definition of Done:** §14.7

### BJ-360 · Romanian web pages and store listing

- **Type:** Story · **Priority:** Medium · **Phase:** v2 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-358
- **Requirements:** LEG-1, FR-162
- **Labels:** docs, legal · **Track:** DOCS
- **Description:** As a Romanian player, I want the privacy policy and store text in Romanian, so I understand them.
- **Acceptance criteria:**
  1. `web/confidentialitate.html` and `web/termeni.html` mirror the Swedish pages; `docs/store/listing-ro.md` within the Play limits.
- **Tests (write first):** `check-docs` covers the Romanian pages and listing.
- **Definition of Done:** §14.7

### BJ-361 · Daily challenge per country

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-356
- **Requirements:** FR-070, FR-071, FR-162
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a Romanian player, I want a Romanian daily challenge with its own leaderboard and streak, so I compete with players in my country.
- **Acceptance criteria:**
  1. Daily challenges, answers, stats, leaderboard and streaks are keyed by language; Swedish data stays as it is (`lang = 'sv'`).
  2. Protocol 7: `get_daily`, `submit_daily` and `get_daily_leaderboard` take an optional `lang` (default `sv`); the Romanian day starts at midnight Europe/Bucharest and uses the Romanian pool, library and dictionaries.
  3. Stats, export and deletion include both languages.
- **Tests (write first):** SQL tests for a Romanian day next to a Swedish one (separate letters, leaderboards and streaks, Bucharest midnight); protocol fixtures.
- **Definition of Done:** §14.7

---

### BJ-362 · Flags in the language picker

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-351
- **Requirements:** FR-001
- **Labels:** i18n, onboarding · **Track:** APP
- **Description:** As a new player who reads neither Swedish nor Romanian, I want a flag beside each language, so I can find mine.
- **Acceptance criteria:**
  1. The first-launch language screen shows a flag beside each language; the screen still switches to the chosen language at once (owner's call, BJ-351 unchanged).
  2. The language choice in Settings shows the flag beside each language.
- **Tests (write first):** LanguageScreen shows 🇸🇪 and 🇷🇴; Settings shows "🇷🇴 Română".
- **Definition of Done:** §14.7

### BJ-365 · Modern Romanian first names

- **Type:** Story · **Priority:** High · **Phase:** v2 · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-355
- **Requirements:** CNT-2
- **Labels:** content, dictionary · **Track:** CONTENT
- **Description:** As a Romanian player, I want today's first names (Nicholas, Ianis, Sofia, Amelia …) to count as known words, so the "Prenume" category is fair to children and young parents.
- **Acceptance criteria:**
  1. The `ro/fornamn` dictionary merges the curated list, names given to children in Romania and Moldova in recent years, and the given names of people from Romania and Moldova born from 1985 in Wikidata (CC0).
  2. The query and retrieval date are recorded in the seed file; the bundle source names Wikidata; the app bundles and the SQL seed are regenerated.
- **Tests (write first):** content test: Nicholas, Ianis, Rareș, Sofia, Amelia and other modern names are known; the list has more than 800 names.
- **Definition of Done:** §14.7

---

### BJ-412 · More Romanian occupations, modelled on COR

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-355
- **Requirements:** FR-041
- **Labels:** content, owner request 2026-12-10 · **Track:** CONTENT
- **Description:** As a Romanian player, I want common occupations such as "oier" to be known answers for Meserie, following the Romanian Classification of Occupations (COR).
- **Acceptance criteria:**
  1. `pipeline/seed/ro/meserie.txt` holds the everyday one-word occupations of COR (traditional crafts, farming, medicine, trades, arts, sport, transport, services), including "oier".
  2. Bundles and `supabase/seed/dictionary_entries.sql` are rebuilt; the live database matches.
- **Tests (write first):** the pipeline `--check` and dictionary parity tests.
- **Definition of Done:** §14.7

### BJ-413 · Import the full official COR list

- **Type:** Story · **Priority:** Low · **Phase:** Later · **Estimate:** 2 SP
- **Status:** BLOCKED (the official file on mmuncii.ro was unreachable from the build container on 2026-12-10 and again on 2026-12-11; the owner can download it and commit it under `pipeline/sources/`)
- **Depends on:** BJ-412
- **Requirements:** FR-041
- **Labels:** content · **Track:** CONTENT
- **Description:** As the owner, I want the dictionary checked against the full official COR list (Ministry of Labour, "lista alfabetică a ocupațiilor COR"), so no common occupation is missing.
- **Acceptance criteria:**
  1. The official alphabetical COR list (an official text, not protected by copyright under Law 8/1996 art. 9) is stored under `pipeline/sources/` with its retrieval date.
  2. A pipeline step keeps the one- and two-word titles a player would write and merges them into `meserie`.
- **Tests (write first):** pipeline test for the title filter.
- **Definition of Done:** §14.7

### BJ-414 · Romanian occupations from ESCO (official EU classification)

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-412
- **Requirements:** FR-041
- **Labels:** content · **Track:** CONTENT
- **Description:** As a Romanian player, I want every common occupation accepted, while the official COR file (BJ-413) cannot be fetched. ESCO is the EU classification that COR follows (ISCO-08) and has Romanian labels for its ~3,000 occupations under CC BY 4.0.
- **Acceptance criteria:**
  1. `pipeline/seed/ro/esco-meserie.txt` holds the Romanian preferred and alternative ESCO labels (both gender forms, at most 4 words and 40 characters) with its own `esco-meserie.meta.json` (source, CC BY 4.0, retrieval date).
  2. The pipeline lets a list carry its own provenance, and CC0 lists join an attribution licence; `ro/yrke` ships as CC BY 4.0 with ESCO named in docs/LICENSES.md.
  3. Live `dictionary_entries` (ro, yrke) updated.
- **Tests (write first):** pipeline tests for the per-list meta and the licence merge.
- **Definition of Done:** §14.7

## BJ-E23 · Audit remediation

> Goal: close the findings of `PROJECT_AUDIT_REPORT.md` (2026-12-09, reviewed 2026-12-10). Owner decisions of 2026-12-10 are recorded in the report and in `docs/OPEN-QUESTIONS.md`. **Feature freeze** until the P0 stories here are DONE and a real game has been played on two phones (`CLAUDE.md`). Director tasks: `docs/OWNER-TASKS.md`.

### BJ-370 · Audit remediation plan, owner decisions and owner task list

- **Type:** Task · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-364
- **Requirements:** NFR-MAINT-1
- **Labels:** audit (§20) · **Track:** DOCS
- **Description:** As the owner, I want every open finding of `PROJECT_AUDIT_REPORT.md` turned into a story, my decisions of 2026-12-10 recorded, and the tasks only I can do listed in one place, so remediation can run one story per push.
- **Acceptance criteria:**
  1. Each open finding has a story in this epic or is named in an existing story.
  2. The owner decisions are in the audit report, `docs/OPEN-QUESTIONS.md` and `CLAUDE.md` (feature freeze).
  3. `docs/OWNER-TASKS.md` lists the Director tasks with the story or finding they unblock.
- **Tests (write first):** `npm run check:backlog` and `check:docs` pass.
- **Definition of Done:** §14.7

### BJ-371 · Free-text chat and school packs hidden until the owner turns them on

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-370
- **Requirements:** FR-082, LEG-2
- **Labels:** audit (D1) · **Track:** DB+APP
- **Description:** As the owner, I want free-text chat and the school packs hidden at launch (decision 2026-12-10), so that moderation and age questions are settled before they ship. Free-text chat stays off until the owner decides otherwise.
- **Acceptance criteria:**
  1. The `freeTextChat` flag defaults to off on the server and in the app; existing rooms with free chat fall back to phrases.
  2. A new flag `schoolPacks` (default off) hides the school categories in the picker and the server refuses them in new rooms while it is off.
  3. Turning a flag on in `app_config.flags` brings the feature back without an app update.
- **Tests (write first):** SQL tests for both flags; component tests of the chat-mode picker and the category picker.
- **Definition of Done:** §14.7

### BJ-372 · The host keeps the role for 90 seconds in the background

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-363
- **Requirements:** FR-027
- **Labels:** audit (OQ-76) · **Track:** DB
- **Description:** As a host, I want a short call or a message not to cost me the host role. Owner decision 2026-12-10: `hostTimeoutSeconds` goes from 30 to 90.
- **Acceptance criteria:**
  1. `app_config.room_timing.hostTimeoutSeconds` is 90 (the functions' 30 s fallback applies only if the key is missing).
  2. A host unseen for 89 s keeps the role; at 91 s it passes on.
- **Tests (write first):** SQL presence tests at 89 s and 91 s.
- **Definition of Done:** §14.7

### BJ-373 · A closed room shows "Rummet är stängt", not a spinner

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-029
- **Labels:** audit (APP-5) · **Track:** APP
- **Description:** As a guest, I want to be told when the host closes the room or it closes for inactivity, instead of an endless loading screen.
- **Acceptance criteria:**
  1. `CLOSED` renders the room-closed state with a button to Home, from any phase.
  2. The recent-rooms list forgets the room.
- **Tests (write first):** Component test: a `CLOSED` snapshot during ANSWERING, VALIDATING and LOBBY.
- **Definition of Done:** §14.7

### BJ-374 · The player sees when their answers did not arrive

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-033, NFR-REL-1
- **Labels:** audit (APP-3) · **Track:** APP
- **Description:** As a player, I want a clear message when my answers for a round were not received (late or failed), so a zero is never a mystery.
- **Acceptance criteria:**
  1. A `too_late` or failed submission shows a banner in validation and in the round results.
  2. The banner names the reason (late or network).
- **Tests (write first):** Component tests of Validation and RoundResults with each status.
- **Definition of Done:** §14.7

### BJ-375 · Reports are saved at every tap, not only on "Klar"

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-040, FR-041
- **Labels:** audit (DB-1, APP-8) · **Track:** DB+APP+CORE
- **Description:** As a reviewer, I want every answer I mark as wrong to count even if the timer runs out before I press "Klar". Owner decision 2026-12-10: each tap is sent at once; "Klar" only says I am done.
- **Acceptance criteria:**
  1. A report toggle is sent to the server at once and stored for the open category; undoing it removes it.
  2. When the timer closes the category, stored reports count whether or not the player pressed "Klar".
  3. "Klar" still advances early when every eligible player is done.
  4. Retries are idempotent; the protocol version is bumped.
- **Tests (write first):** SQL: reports stored without done count at the timer; toggle off removes; component test of Validation sending each tap.
- **Definition of Done:** §14.7

### BJ-376 · The server accepts answer updates until the grace ends

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-366
- **Requirements:** FR-033, NFR-REL-1
- **Labels:** audit (APP-2, APP-4, A6) · **Track:** DB+APP
- **Description:** As a player, I want an early send (app in the background, OQ-79) not to lock my sheet, and a little server-side slack so latency does not cost me the round.
- **Acceptance criteria:**
  1. `submit_answers` replaces the earlier submission until `grace_until`; the last one before the grace counts.
  2. The sheet unlocks again when the player returns while the round is still open.
  3. The grace check adds one second of server-side slack (configurable).
- **Tests (write first):** SQL: two submissions, the second counts; a submission inside the slack is accepted, after it `too_late`; app test: returning from background unlocks the sheet.
- **Definition of Done:** §14.7

### BJ-377 · Leaving a game cleanly: in-game menu and the Android back button

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-376
- **Requirements:** FR-029
- **Labels:** audit (APP-2, APP-9, E1) · **Track:** APP
- **Description:** As a player, I want to leave a game on purpose (menu or back button, with a confirmation), with my answers flushed and the server told, instead of being trapped or leaving silently.
- **Acceptance criteria:**
  1. An in-game menu offers Leave, Rules and Report.
  2. Android back asks for confirmation; confirming flushes the draft and calls `leave_room`.
  3. Removing the room route flushes the draft.
- **Tests (write first):** Component tests of the menu, the back handler and route removal.
- **Definition of Done:** §14.7

### BJ-378 · Typo tolerance merges only swapped letters and Å/Ä/Ö

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-042
- **Labels:** audit (CORE-1) · **Track:** CORE+DB
- **Description:** As a player, I want different correct answers ("Island" and "Irland") to stay different. Owner decision 2026-12-10: only adjacent transpositions and Å/Ä/Ö-versus-A/O are treated as the same answer.
- **Acceptance criteria:**
  1. "Stockhlom" matches "Stockholm"; "Orebro" matches "Örebro" (both forms still ≥ 6 code points, so "Malmo" / "Malmö" stays different as in PRD §6.5).
  2. "Island"/"Irland", "Lärare"/"Läkare", "Martin"/"Martina" stay distinct.
  3. TypeScript and SQL agree on every vector; PRD §6.5 is updated.
- **Tests (write first):** New shared vectors run in game-core and in `rules.test.ts`.
- **Definition of Done:** §14.7

### BJ-379 · The app tolerates new server fields and events

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-REL-6, NFR-SEC-9
- **Labels:** audit (ARCH-1, CORE-4, REV-1) · **Track:** APP+CORE
- **Description:** As an installed app, I want an additive server change (a new key, a new event type, a new enum value I never show) not to break me, so the server can evolve without a forced update. This also closes REV-1 for builds older than protocol 9 going forward.
- **Acceptance criteria:**
  1. Responses and events drop unknown keys instead of failing; requests stay strict.
  2. Unknown event types are ignored.
  3. A missing required key is still `invalid_response`.
- **Tests (write first):** Protocol and app tests with an extra key, an unknown event and a missing key.
- **Definition of Done:** §14.7

### BJ-380 · A refunded Club purchase takes back the Club drops

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-341
- **Requirements:** FR-120
- **Labels:** audit (REV-2) · **Track:** DB
- **Description:** As the owner, I want a refund to switch off the packs a Club membership claimed, while a normal expiry keeps them (ADR 0009).
- **Acceptance criteria:**
  1. A refund (`REFUND`, or `CANCELLATION` with `CUSTOMER_SUPPORT`) sets the member's `source = 'club'` pack rows inactive.
  2. `EXPIRATION` keeps them.
  3. A new purchase reactivates them; the job run twice changes nothing.
- **Tests (write first):** SQL: refund after a claim, then a drop category is refused in `create_room`; expiry keeps; refund then purchase restores.
- **Definition of Done:** §14.7

### BJ-381 · Public rooms respect blocks against every seated player

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-160
- **Requirements:** FR-092
- **Labels:** audit (REV-6) · **Track:** DB
- **Description:** As a player who blocked someone, I want never to be matched with them in a public room, whoever is host.
- **Acceptance criteria:**
  1. `quick_play` and the public list skip rooms where any seated member blocked me or I blocked them.
  2. Joining a public room by code checks the same.
- **Tests (write first):** SQL: blocked non-host member in both directions.
- **Definition of Done:** §14.7

### BJ-382 · Snabbspel cannot be captured by a host who never starts

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-160
- **Requirements:** FR-150
- **Labels:** audit (REV-5) · **Track:** DB
- **Description:** As a player, I want Snabbspel to find a room that will actually start.
- **Acceptance criteria:**
  1. Rooms I left in the last 10 minutes are skipped.
  2. A full lobby or one waiting more than 3 minutes is not offered.
  3. Losing the last seat tries the next room before a new one is created; `quick_play` also counts against the room-creation limit.
- **Tests (write first):** SQL tests for each rule.
- **Definition of Done:** §14.7

### BJ-383 · Players can see that a room is public

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-160
- **Requirements:** FR-150
- **Labels:** audit (REV-8) · **Track:** DB+APP+CORE
- **Description:** As a host or guest, I want to know a room is public, and the host should not be offered settings the server refuses there.
- **Acceptance criteria:**
  1. The room snapshot has `isPublic` (protocol bump).
  2. The lobby shows a "Offentligt rum" label; password and free chat are hidden for a public room.
- **Tests (write first):** Protocol fixture; SQL snapshot test; component test of the lobby and settings.
- **Definition of Done:** §14.7

### BJ-384 · Turning consent off is never undone by the server copy

- **Type:** Bug · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-006, NFR-PRIV-2
- **Labels:** audit (APP-6) · **Track:** APP
- **Description:** As a player who withdrew analytics consent, I want it to stay withdrawn even if the upload failed or I closed the app at once (GDPR).
- **Acceptance criteria:**
  1. Server settings never raise `analyticsConsent` from false or null to true.
  2. A local change not yet uploaded wins over the server copy at the next start.
- **Tests (write first):** Unit test: consent off, upload fails, restart, consent stays off.
- **Definition of Done:** §14.7

### BJ-385 · Invisible characters cannot dodge duplicate detection

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-042
- **Labels:** audit (CORE-2) · **Track:** CORE+DB
- **Description:** As a player, I want "Oslo" and "Os\u200blo" to be the same answer.
- **Acceptance criteria:**
  1. Format and control characters are removed from answers in TypeScript and SQL.
  2. Vectors cover zero-width space, joiner and soft hyphen.
- **Tests (write first):** Shared vectors.
- **Definition of Done:** §14.7

### BJ-386 · The first-letter rule accepts the answer with its article

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-041
- **Labels:** audit (CORE-3) · **Track:** CORE+DB
- **Description:** As a player, I want "The Who" to be valid for T: article removal is for comparison only (PRD §6.5).
- **Acceptance criteria:**
  1. The round letter may match the answer with or without the leading article.
  2. Comparison still ignores the article.
- **Tests (write first):** Vectors for "The Who", "En man som heter Ove", "O noapte furtunoasă".
- **Definition of Done:** §14.7

### BJ-387 · A nickname with its "#2" suffix always fits the protocol

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-002
- **Labels:** audit (CORE-5) · **Track:** CORE+DB
- **Description:** As a player, I want an emoji nickname not to break everyone's room snapshot.
- **Acceptance criteria:**
  1. Player nicknames are bounded in code points, suffix included, on both sides.
  2. A 16-emoji nickname with "#2" parses.
- **Tests (write first):** Protocol and SQL tests.
- **Definition of Done:** §14.7

### BJ-388 · Only connected players count as reviewers

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-363
- **Requirements:** FR-041
- **Labels:** audit (DB-2) · **Track:** DB
- **Description:** As a reviewer, I want a player whose app died not to block or tie the vote.
- **Acceptance criteria:**
  1. Eligibility and early advance use players seen within `hostTimeoutSeconds`.
  2. A three-player room with one dead app can invalidate with one report.
- **Tests (write first):** SQL test with one stale player.
- **Definition of Done:** §14.7

### BJ-389 · Player reports need a shared room

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-091
- **Labels:** audit (SEC-2) · **Track:** DB
- **Description:** As a player, I want three throwaway accounts not to be able to mute me.
- **Acceptance criteria:**
  1. `report_player` requires that reporter and target shared a room in the last 7 days, and the room id must be that room.
  2. Reports that fail the check do not count towards auto-mute.
- **Tests (write first):** SQL: three never-met accounts report X, no mute.
- **Definition of Done:** §14.7

### BJ-390 · STOPP checks the real filled count

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-376
- **Requirements:** FR-034, NFR-SEC-2
- **Labels:** audit (SEC-3) · **Track:** DB+APP
- **Description:** As a player, I want a modified client not to end every round at once.
- **Acceptance criteria:**
  1. `press_stop` carries the answers (submit and stop in one call) and the server counts them.
  2. A claim without answers is `stop_not_allowed`.
- **Tests (write first):** SQL and app tests.
- **Definition of Done:** §14.7

### BJ-391 · The request budget cannot be bypassed

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-SEC-4
- **Labels:** audit (SEC-1) · **Track:** DB
- **Description:** As the owner, I want every RPC call counted, including reads and failures.
- **Acceptance criteria:**
  1. GET calls to RPCs are refused by the pre-request hook.
  2. A failing call is still counted (counted outside the request's rollback, or by a gateway rule).
- **Tests (write first):** SQL tests with the hook in the same transaction, including a failing RPC.
- **Definition of Done:** §14.7

### BJ-392 · Retention closes the storage gaps

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-SEC-5, LEG-1
- **Labels:** audit (SEC-4, DB-8) · **Track:** DB
- **Description:** As the owner, I want the free-tier storage not to fill with stale data.
- **Acceptance criteria:**
  1. Anonymous users inactive 180 days without purchases are deleted.
  2. `cron.job_run_details` older than 7 days and minute request counters older than 1 hour are pruned.
  3. `answer_frequency` keeps only answers seen at least twice after 30 days.
- **Tests (write first):** Retention SQL tests.
- **Definition of Done:** §14.7

### BJ-393 · Sandbox purchases are refused unless allowed

- **Type:** Bug · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-120
- **Labels:** audit (SEC-6) · **Track:** DB
- **Description:** As the owner, I want test purchases not to grant Pro in production.
- **Acceptance criteria:**
  1. The webhook rejects sandbox events unless `REVENUECAT_ALLOW_SANDBOX=true`.
  2. The secret is checked before the body is read.
- **Tests (write first):** Unit tests of the webhook logic.
- **Definition of Done:** §14.7

### BJ-394 · Every commit on main gets a CI verdict and the web build waits for it

- **Type:** Task · **Priority:** Highest · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-MAINT-1
- **Labels:** audit (OPS-1, OPS-2, H4) · **Track:** ORCH
- **Description:** As the owner, I want no unverified commit to reach the web game.
- **Acceptance criteria:**
  1. CI on `main` does not cancel superseded runs.
  2. The Pages deployment runs only after a successful CI run of the same commit.
- **Tests (write first):** Workflow review; check-script test if one exists.
- **Definition of Done:** §14.7

### BJ-395 · The quality gate runs on Windows

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-MAINT-1
- **Labels:** audit (MAINT-1, H5) · **Track:** ORCH
- **Description:** As the owner on Windows, I want `npm run verify` to pass on my machine.
- **Acceptance criteria:**
  1. `.gitattributes` with `* text=auto eol=lf`.
  2. Check scripts and their tests use `path.posix` or normalise separators.
- **Tests (write first):** Check-script tests with Windows-style paths.
- **Definition of Done:** §14.7

### BJ-396 · Checks fail closed

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-SEC-9
- **Labels:** audit (OPS-8, OPS-10) · **Track:** ORCH
- **Description:** As the owner, I want a broken audit or scan to fail instead of looking clean.
- **Acceptance criteria:**
  1. The audit gate fails when the report is missing or has no metadata.
  2. The secret scanner knows database URLs, keystore passwords and connection strings; an allow comment needs a reason.
- **Tests (write first):** Unit tests with sample strings and an empty audit report.
- **Definition of Done:** §14.7

### BJ-397 · The room store ignores snapshots of another room

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-029
- **Labels:** audit (APP-7) · **Track:** APP
- **Description:** As a player, I want opening a second room never to mix the two.
- **Acceptance criteria:**
  1. Snapshots and events for a room other than the current one are dropped.
  2. Leaving the route resets the store.
- **Tests (write first):** Store tests.
- **Definition of Done:** §14.7

### BJ-398 · A dead session is noticed and recovered

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-003
- **Labels:** audit (APP-12) · **Track:** APP
- **Description:** As a player, I want a revoked or expired token to lead to a new sign-in, not to every call failing.
- **Acceptance criteria:**
  1. The app listens to `onAuthStateChange`; on sign-out or a refresh failure it signs in again and refreshes the profile.
- **Tests (write first):** Session store tests.
- **Definition of Done:** §14.7

### BJ-399 · Safeguards for players under 13

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-371
- **Requirements:** LEG-2, FR-006
- **Labels:** audit (OPS-16) · **Track:** APP+DB
- **Description:** As a parent, I want a child under 13 to play without free text and without telemetry. Owner decision 2026-12-10: the under-13 path stays, free-text chat is off.
- **Acceptance criteria:**
  1. Analytics and crash reporting can never be turned on for an under-13 profile.
  2. Under 13 cannot enter public rooms (already enforced; tested) and never sees free text from others (chat, custom category names in public rooms).
  3. The store listing and privacy policy describe the under-13 path consistently.
- **Tests (write first):** App and SQL tests; doc check.
- **Definition of Done:** §14.7

### BJ-400 · Low-severity game-loop corrections

- **Type:** Bug · **Priority:** Low · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-033, FR-034
- **Labels:** audit (DB-12..18, CORE-12, SEC-8, SEC-10) · **Track:** DB
- **Description:** As a player, I want the rare edge cases of the round loop to behave.
- **Acceptance criteria:**
  1. `submit_answers` re-checks the state after the lock; deadlines use `clock_timestamp()` after the lock.
  2. `expectedVersion` is required for host transitions.
  3. Leaving or kicking re-checks "all done"; the daily challenge has 60 s of grace at midnight; an event for a missing profile is retried.
  4. The letter after an exhausted pool differs from the last one; the state guard reads the stored grace; a per-room password failure cap and bcrypt cost 10.
- **Tests (write first):** One SQL test per item, written first.
- **Definition of Done:** §14.7

### BJ-401 · Review groups are computed once per category

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-PERF-1
- **Labels:** audit (DB-9, F2) · **Track:** DB
- **Description:** As a large room, I want the review screen not to recompute all pairs per player.
- **Acceptance criteria:**
  1. Duplicate groups are stored when the category opens; `get_review` reads them.
  2. Pairs with a length difference above 1 are skipped.
- **Tests (write first):** SQL test with 50 players and long answers under a time bound.
- **Definition of Done:** §14.7

### BJ-402 · No thundering herd at deadlines

- **Type:** Story · **Priority:** Low · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-PERF-1
- **Labels:** audit (APP-10, APP-11, F3, F4) · **Track:** APP
- **Description:** As the backend, I want `advance_room` not to be called by 50 clients in the same millisecond.
- **Acceptance criteria:**
  1. The host calls first; others wait a random 300–1500 ms and skip if a newer version arrived.
  2. `RoomScreen` selects only the fields it renders.
- **Tests (write first):** App tests with fake timers.
- **Definition of Done:** §14.7

### BJ-403 · Client-against-harness integration test of a full game

- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-363
- **Requirements:** NFR-REL-1
- **Labels:** audit (G1) · **Track:** APP+DB
- **Description:** As the team, I want one test that runs the real app stores and connection code against the SQL harness for a full game, with the clock past 300 s, so contract breaks like APP-1 are caught.
- **Acceptance criteria:**
  1. A test drives two clients through create, join, rounds, review and results against Postgres.
  2. It fails if the heartbeat is removed.
- **Tests (write first):** The test itself.
- **Definition of Done:** §14.7

### BJ-404 · Monitoring jobs fail loudly without their secrets

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-OBS-3
- **Labels:** audit (OPS-5, H3) · **Track:** ORCH
- **Description:** As the owner, I want the keep-alive, usage alert and health jobs to fail visibly when their secrets are missing.
- **Acceptance criteria:**
  1. Each scheduled workflow exits non-zero with a clear message when a required secret is unset.
- **Tests (write first):** Workflow review.
- **Definition of Done:** §14.7

### BJ-405 · The daily challenge cannot be farmed

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** FR-071
- **Labels:** audit (SEC-5, APP-13, C10) · **Track:** DB
- **Description:** As a daily player, I want a fair leaderboard.
- **Acceptance criteria:**
  1. Rarity is hidden until the day is final.
  2. `get_daily` records a start time; a submission more than 90 s + 10 s after it is refused.
- **Tests (write first):** SQL tests.
- **Definition of Done:** §14.7

### BJ-406 · Club stays active through billing retries

- **Type:** Bug · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-340
- **Requirements:** FR-120
- **Labels:** audit (REV-7) · **Track:** DB
- **Description:** As a paying member, I want no lapse between expiry and the renewal event.
- **Acceptance criteria:**
  1. `bj.has_club` allows 24 h after `expires_at`.
  2. `SUBSCRIPTION_EXTENDED` and `BILLING_ISSUE` are handled as RevenueCat documents.
- **Tests (write first):** SQL and webhook unit tests.
- **Definition of Done:** §14.7

### BJ-407 · Documents match the product again

- **Type:** Task · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-370
- **Requirements:** NFR-MAINT-1
- **Labels:** audit (MAINT-3, MAINT-4, REV-10, §13.5, D8) · **Track:** DOCS
- **Description:** As a newcomer, I want the PRD, security review, cost plan, API and privacy documents to describe what exists.
- **Acceptance criteria:**
  1. PRD: Club, Romania and web as built, owner decisions of 2026-12-10, review rule after BJ-375.
  2. `SECURITY-REVIEW.md` covers all migrations; S3 status corrected.
  3. `COSTS.md` lists SonarCloud and the mail domain with verification dates; `API.md` says `get_entitlements` writes; `PRIVACY.md` covers strangers in public rooms and the web client.
  4. Backlog header and phase summary are current; references to workflows that do not exist are removed.
- **Tests (write first):** `check:docs`, `check:privacy`.
- **Definition of Done:** §14.7

### BJ-408 · Romanian first names through the pipeline

- **Type:** Task · **Priority:** Low · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-365
- **Requirements:** CNT-2
- **Labels:** audit (REV-9) · **Track:** CONTENT
- **Description:** As the owner, I want the Romanian first names reproducible with a recorded query and a minimum bearer count.
- **Acceptance criteria:**
  1. Both Wikidata queries are recorded; a minimum count drops "Júnior", "Collins", "Lee".
  2. The hand-added names have a recorded source in `docs/LICENSES.md`.
- **Tests (write first):** Content tests.
- **Definition of Done:** §14.7

### BJ-409 · Sweep commits per room

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** —
- **Requirements:** NFR-REL-2
- **Labels:** audit (DB-3, B3) · **Track:** DB
- **Description:** As the backend, I want the minute sweep not to lock every open room in one transaction.
- **Acceptance criteria:**
  1. The sweep is a procedure committing per due room with `skip locked`.
- **Tests (write first):** SQL concurrency test with two connections.
- **Definition of Done:** §14.7

### BJ-410 · Public rooms and Club: low-severity batch

- **Type:** Bug · **Priority:** Low · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-160
- **Requirements:** FR-150
- **Labels:** audit (REV low list, REV-13) · **Track:** DB+APP
- **Description:** As a player, I want the small public-room and Club defects fixed.
- **Acceptance criteria:**
  1. A banned player sees the real date, not "{until}".
  2. The Home public-rooms card is hidden for under-13 profiles.
  3. Custom category names are refused in public rooms (phrases only).
  4. Reserved drop names block custom categories only once the drop is live.
  5. `ownsProduct('club')` reads the club entitlement.
  6. The `/public` accessibility audit runs with the flag on; the kicked-player test really kicks.
- **Tests (write first):** One test per item.
- **Definition of Done:** §14.7

### BJ-411 · Invite links ready for our own domain, with a domain test

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-141
- **Requirements:** FR-011
- **Labels:** audit (PROD-2, OQ-91) · **Track:** ORCH
- **Description:** As the owner, I want everything ready for the domain I will buy before production (decision 2026-12-10), so switching is one command, and production readiness includes the domain and a test of it.
- **Acceptance criteria:**
  1. `node scripts/link-domain.mjs --set <domain>` moves the Android intent filter (`/r`, autoVerify), iOS associated domain, `extra.pagesDomain` / `pagesBaseUrl` and `web/CNAME` to the domain; the Pages workflow builds the web game for `/play` when `web/CNAME` exists.
  2. `npm run verify` checks that these settings agree (`check:links`).
  3. `npm run check:domain` tests the live domain: `assetlinks.json` as JSON without redirect with the package and a real SHA-256 fingerprint, and the join fallback, privacy pages and web game answer.
  4. `docs/RELEASE.md` makes the own domain and a passing domain test a production-readiness check; `docs/runbooks/own-domain.md` lists the owner's steps.
- **Tests (write first):** `scripts/__tests__/link-domain.test.mjs` (config, switch, consistency, live test with a fake fetch).
- **Definition of Done:** §14.7

### BJ-415 · Intermediate daily leaderboard, final at midnight

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-405
- **Requirements:** FR-071
- **Labels:** owner decision 2026-12-11 · **Track:** DB+APP
- **Description:** As a daily player, I want to see where I stand during the day; at midnight the list becomes final. The owner found an empty board until midnight unappealing.
- **Acceptance criteria:**
  1. Before midnight `get_daily_leaderboard` returns the live board with `final: false`; the app labels it "intermediate, final list at midnight".
  2. A player's own result shows the intermediate total and rank; the points per answer (rarity) stay hidden until final (BJ-405 AC1 kept for single answers).
  3. At midnight the board and results are frozen and `final: true`.
- **Tests (write first):** SQL tests (daily-fair, daily) and app tests (daily, leaderboard).
- **Definition of Done:** §14.7

### BJ-416 · Stop rule "first done": the first STOPP ends the round for everyone

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-390
- **Requirements:** FR-020
- **Labels:** owner request 2026-12-11 · **Track:** CORE+DB+APP
- **Description:** As a host, I want a stop rule where whoever is done first (with what they know) presses STOPP and the round stops for everybody, so speed counts as well.
- **Acceptance criteria:**
  1. `StopRule` gains `any_filled` (protocol 21): STOPP is allowed with at least one answer; game-core, SQL and the app agree.
  2. Create room offers "Först klar" / "First done" / "Primul gata"; the answering screen explains that the first STOPP stops the round for everyone.
- **Tests (write first):** game-core vectors, SQL press-stop test, app tests.
- **Definition of Done:** §14.7

### BJ-417 · Google search link beside each answer in the review

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-375
- **Requirements:** FR-040
- **Labels:** owner request 2026-12-11 · **Track:** APP
- **Description:** As a player reviewing answers, I want a link that searches Google for the category and the word in the room's language, so I can check whether an answer is valid.
- **Acceptance criteria:**
  1. Each answer group in the review has a "Search" link to `https://www.google.com/search?q=<category> <word>&hl=<room language>`.
  2. The link always opens a new tab (web) or the browser (phone); the game stays open.
- **Tests (write first):** app tests for the URL and the opening.
- **Definition of Done:** §14.7

### BJ-418 · Pass-and-play straight from Home

- **Type:** Story · **Priority:** Medium · **Phase:** MVP · **Estimate:** 1 SP
- **Status:** DONE
- **Depends on:** BJ-219
- **Requirements:** FR-074
- **Labels:** owner request 2026-12-11 · **Track:** APP
- **Description:** As a group with one phone, I want to find "several players, one phone" on Home, not only inside solo practice. The owner asked for this mode without finding it.
- **Acceptance criteria:**
  1. Home shows a "Flera på en telefon" card that opens `/pass`, also offline.
- **Tests (write first):** Home route test; accessibility audit of Home.
- **Definition of Done:** §14.7

### BJ-419 · Swedish first names from SCB and Wikidata

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-408
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 · **Track:** CONTENT
- **Description:** As a Swedish player, I want the first-name dictionary to come from real name data, not only a hand-written list (owner request 2026-12-11, exception to the feature freeze).
- **Acceptance criteria:**
  1. SCB name statistics (table BE0001TNamn10, CC0) are stored with the query and counts; names with at least 100 bearers ship.
  2. Wikidata given names of people from Sweden are stored with the query and counts; names with at least 2 bearers ship.
  3. The hand-written list stays as a supplement with its own recorded source; all three sources are in `docs/LICENSES.md`.
- **Tests (write first):** pipeline tests for the generated lists; content test for common names.
- **Definition of Done:** §14.7

### BJ-420 · Swedish occupations from ESCO

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-414
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 · **Track:** CONTENT
- **Description:** As a Swedish player, I want the occupation dictionary to come from the official EU classification, like the Romanian one (BJ-414), not only a hand-written list.
- **Acceptance criteria:**
  1. Swedish ESCO occupation labels (preferred and alternative, CC BY 4.0) are stored with their source and merged into `yrke`, filtered to titles a player would write.
  2. The hand-written list stays as a supplement with its own recorded source.
- **Tests (write first):** content test for common occupations; pipeline build.
- **Definition of Done:** §14.7

### BJ-421 · Swedish animals, plants and fungi from Dyntaxa

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-210
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 (all categories as good as possible) · **Track:** CONTENT
- **Description:** As a Swedish player, I want every real Swedish species name to count, not only the hand-made lists.
- **Acceptance criteria:**
  1. Swedish names from Dyntaxa (SLU Artdatabanken, CC0, via ChecklistBank) are grouped by classification into birds, fish, insects, animals, plants and fungi, with the retrieval and filter rule recorded.
  2. Only species and genera ship; hybrids, alternatives, races and abbreviations are left out.
  3. The hand lists stay for everyday names Dyntaxa writes differently (räv, björk, humla).
- **Tests (write first):** content tests for known names and sizes.
- **Definition of Done:** §14.7

### BJ-422 · Places, waters, dog breeds, sports and colours from recorded Wikidata queries

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-210
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 (all categories as good as possible) · **Track:** CONTENT
- **Description:** As a player in Sweden or Romania, I want every real town, lake, river, dog breed, sport and colour to count, not only the hand-made lists.
- **Acceptance criteria:**
  1. `npm run wd-lists -w @bokstavsjakt/pipeline` writes one seed list per recorded SPARQL query (CC0); the query and retrieval date sit in the list's header and a test checks they match the registry.
  2. Swedish: every tätort and småort, lakes and rivers in Sweden, well-known world waters and cities, dog breeds, sports and colours. Romanian: every locality, Romanian waters, well-known world waters and cities, dog breeds, sports and colours.
  3. Labels are cleaned the way players write them (no disambiguation, no ids or numbers); Romanian waters also ship without the generic word ("Lacul Sevan" → "Sevan").
  4. Noisy classes (food, clothes, instruments) stay hand-made.
- **Tests (write first):** pipeline tests for the queries, labels and recorded headers; content tests for known names and sizes.
- **Definition of Done:** §14.7

### BJ-423 · Romanian animals, plants and fungi from Wikidata

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-422
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 (all categories as good as possible) · **Track:** CONTENT
- **Description:** As a Romanian player, I want every real Romanian species name to count, not only the hand-made lists.
- **Acceptance criteria:**
  1. Romanian names of species and genera (the Romanian Wikipedia titles that differ from the scientific name) are grouped by taxonomy into birds, fish, insects, other animals, plants and fungi, with the recorded query.
  2. The taxonomy walk runs on QLever (same Wikidata data, CC0), because it times out on the Wikidata Query Service.
  3. Titles that are Latin synonyms are left out; the hand lists stay for everyday names.
- **Tests (write first):** pipeline tests for the Latin filter and the endpoint; content tests for known names and sizes.
- **Definition of Done:** §14.7

### BJ-424 · Fuller hand-made lists for everyday categories

- **Type:** Task · **Priority:** Medium · **Phase:** MVP · **Estimate:** 2 SP
- **Status:** DONE
- **Depends on:** BJ-210
- **Requirements:** CNT-2
- **Labels:** owner request 2026-12-11 (all categories as good as possible) · **Track:** CONTENT
- **Description:** As a player, I want ordinary answers in everyday categories (spices, vegetables, fruit, drinks, instruments, vehicles, clothes, body parts, and in Romanian also flowers and trees) to be known, where no clean open source exists.
- **Acceptance criteria:**
  1. Each of these hand lists roughly doubles in Romanian and grows by a half to two thirds in Swedish, with everyday names and common variants.
  2. Entries that do not belong to the category (brands of clothing, fabrics, definite forms, generic words) are left out.
- **Tests (write first):** content tests for known words and sizes.
- **Definition of Done:** §14.7

### BJ-442 · Capacity safety in production

- **Type:** Story · **Priority:** High · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** TODO
- **Depends on:** BJ-311
- **Requirements:** NFR-SCALE-3, NFR-REL-7
- **Labels:** owner worry 2026-12-11 (limits in production); must be DONE before the public launch (OQ-97) · **Track:** DB+APP+DOCS
- **Description:** As the owner, I want to know before a free-plan limit is reached and players to see a calm message if one is, so a busy day does not turn into bad reviews.
- **Acceptance criteria:**
  1. The usage alert also checks the peak of concurrent realtime connections and messages per day, warns at 50 % and fails at 70 % (OQ-97), and runs hourly in the evening peak; the e-mail says when the OQ-97 upgrade trigger (70 % on 3 days within 7) is met.
  2. When the realtime channel cannot connect (limit reached), the app shows a friendly "Kubi is very busy, try again in a minute" state with retry, and suggests the daily challenge and solo practice, which need no realtime; no crash or blank screen.
  3. Runbook `docs/runbooks/upgrade-plan.md`: switching the same project to Pro, what changes, how long it takes and how to verify; linked from `docs/COSTS.md` and `docs/RELEASE.md`.
- **Tests (write first):** check-usage tests for the new thresholds; app test for the busy state on CHANNEL_ERROR/TIMED_OUT with retry.
- **Definition of Done:** §14.7

---

## BJ-E24 · More countries: Polska, Česko, Ελλάδα, Magyarország

> Goal: Kubi is played in the four most populous EU countries where no strong app for the game exists (owner request 2026-12-11, market check in chat). Germany, France, Italy, Spain, the Netherlands and Portugal are served by Stop 2 (Fanatee), StopotS (Gartic) and local apps; Poland has only a poorly rated local app ("Państwa Miasta", about 2/5), and no current app was found for Czechia, Greece or Hungary. Order by population: Poland (~37 M), Czechia (~11 M), Greece (~10 M), Hungary (~10 M). Each country follows the Romanian pattern (BJ-E22): rules, dictionaries, server, app and store. Letter and diacritic rules are proposed in OQ-95; native-speaker review of the copy is an owner task. Built only after the feature freeze is lifted.

### BJ-425 · Country registry for more than two countries

- **Type:** Story · **Priority:** High · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-358, BJ-361
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, refactor · **Track:** CORE+DB+APP
- **Description:** As the team, I want one registry that describes a game country, so adding a country is data and tests rather than code in many places.
- **Acceptance criteria:**
  1. One table per side (TS `packages/game-core`, SQL `languages`) holds per country: code, flag, UI language, letter pool, folding rules, time zone, category library, dictionaries, seasons, store id and web pages; the app, server and pipeline read it instead of `sv`/`ro` branches.
  2. Protocol version bump: `Lang` becomes the registry's list; clients ignore countries they do not know (forward compatible).
  3. The country switch on Home and in Settings lists every enabled country; a country can be enabled per build (remote config) so a half-built country is hidden.
  4. Every table with per-country data has a `lang` column and an index that starts with it, checked by a test (OQ-96), so one country can be exported on its own later.
  5. Sweden and Romania behave exactly as before (existing vectors and SQL tests unchanged).
- **Tests (write first):** Registry parity vectors TS/SQL; protocol snapshot; app switch test with a third, disabled test country; full Swedish and Romanian suites unchanged.
- **Definition of Done:** §14.7

### BJ-426 · Polish rooms in the core rules

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-425
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, protocol · **Track:** CORE+DB
- **Description:** As a player in Poland, I want rooms played in Polish, so letters and answers follow the rules people know from "Państwa-Miasta".
- **Acceptance criteria:**
  1. The registry gets `pl` (🇵🇱 Polska, Europe/Warsaw) with the letter pool and folding proposed in OQ-95 for ą ć ę ł ń ó ś ź ż.
  2. Polish answers compare by the OQ-95 rule in TS and SQL; the first-letter rule and the letter draw use the same table.
  3. The answer keyboard hint and the "diacritics optional" reminder follow the rule.
- **Tests (write first):** Polish normalisation, first-letter and letter-draw vectors in TS and SQL.
- **Definition of Done:** §14.7

### BJ-427 · Polish dictionaries

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-426
- **Requirements:** CNT-1, CNT-2, CNT-3, FR-162
- **Labels:** content · **Track:** CONTENT
- **Description:** As a player in Poland, I want common answers recognised, so validation is fast and fair.
- **Acceptance criteria:**
  1. Recorded Wikidata queries (BJ-422/423 pattern) for localities, waters, world cities, countries, capitals, dog breeds, sports, colours and species (Polish Wikipedia titles, QLever); official place lists from dane.gov.pl, GUS TERYT (localities) where the licence allows.
  2. First names from PESEL first-name statistics on dane.gov.pl (open licence) and Wikidata; occupations from ESCO in Polish (CC BY 4.0, BJ-414 pattern).
  3. Hand lists for everyday categories (food, drinks, clothes, body parts, instruments, vehicles) reviewed by a native speaker; a profanity list for chat and nicknames.
  4. Bundles, SQL seed, licences and parity vectors updated; the size budget holds.
- **Tests (write first):** Pipeline tests for the Polish seeds and queries; content tests for known words and sizes.
- **Definition of Done:** §14.7

### BJ-428 · Polish rooms, daily challenge and seasons on the server

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-427
- **Requirements:** FR-010, FR-070, FR-071, FR-122, FR-162
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a host in Poland, I want Polish rooms and a Polish daily challenge, so I play and compete with people in my country.
- **Acceptance criteria:**
  1. `create_room` and the daily challenge accept `pl` with the Polish library, dictionaries and profanity list; the Polish day starts at midnight Europe/Warsaw.
  2. Polish seasonal sets (Wigilia, Wielkanoc, Dzień Niepodległości (11 listopada), Andrzejki); no paid packs at launch, Pro works in every country (OQ-70).
- **Tests (write first):** SQL tests for a full Polish round and an Polish day next to the Swedish and Romanian ones.
- **Definition of Done:** §14.7

### BJ-429 · Polish app text, web pages and store listing

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-428
- **Requirements:** FR-001, FR-161, FR-162, LEG-1
- **Labels:** i18n, docs, legal · **Track:** APP+DOCS
- **Description:** As a player in Poland, I want the app, privacy policy and store page in Polish, so I understand everything.
- **Acceptance criteria:**
  1. `app/src/i18n/pl.ts` complete (checked by `npm run check:i18n`), with 🇵🇱 in the language picker; a native speaker has reviewed it (owner task).
  2. Privacy policy and terms in Polish under `web/`; `docs/store/listing-pl.md` within the Play limits; the country is enabled in the registry.
- **Tests (write first):** i18n completeness check for `pl`; `check-web` and `check-docs` cover the Polish pages and listing; app switch test to Polska.
- **Definition of Done:** §14.7

### BJ-430 · Czech rooms in the core rules

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-425
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, protocol · **Track:** CORE+DB
- **Description:** As a player in Czechia, I want rooms played in Czech, so letters and answers follow the rules people know from "Město, jméno, zvíře, věc".
- **Acceptance criteria:**
  1. The registry gets `cs` (🇨🇿 Česko, Europe/Prague) with the letter pool and folding proposed in OQ-95 for á č ď é ě í ň ó ř š ť ú ů ý ž (and the digraph Ch).
  2. Czech answers compare by the OQ-95 rule in TS and SQL; the first-letter rule and the letter draw use the same table.
  3. The answer keyboard hint and the "diacritics optional" reminder follow the rule.
- **Tests (write first):** Czech normalisation, first-letter and letter-draw vectors in TS and SQL.
- **Definition of Done:** §14.7

### BJ-431 · Czech dictionaries

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-430
- **Requirements:** CNT-1, CNT-2, CNT-3, FR-162
- **Labels:** content · **Track:** CONTENT
- **Description:** As a player in Czechia, I want common answers recognised, so validation is fast and fair.
- **Acceptance criteria:**
  1. Recorded Wikidata queries (BJ-422/423 pattern) for localities, waters, world cities, countries, capitals, dog breeds, sports, colours and species (Czech Wikipedia titles, QLever); official place lists from ČSÚ RÚIAN (localities) where the licence allows.
  2. First names from the Ministry of the Interior name statistics (open data) and Wikidata; occupations from ESCO in Czech (CC BY 4.0, BJ-414 pattern).
  3. Hand lists for everyday categories (food, drinks, clothes, body parts, instruments, vehicles) reviewed by a native speaker; a profanity list for chat and nicknames.
  4. Bundles, SQL seed, licences and parity vectors updated; the size budget holds.
- **Tests (write first):** Pipeline tests for the Czech seeds and queries; content tests for known words and sizes.
- **Definition of Done:** §14.7

### BJ-432 · Czech rooms, daily challenge and seasons on the server

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-431
- **Requirements:** FR-010, FR-070, FR-071, FR-122, FR-162
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a host in Czechia, I want Czech rooms and a Czech daily challenge, so I play and compete with people in my country.
- **Acceptance criteria:**
  1. `create_room` and the daily challenge accept `cs` with the Czech library, dictionaries and profanity list; the Czech day starts at midnight Europe/Prague.
  2. Czech seasonal sets (Velikonoce, Den české státnosti, Vánoce, Mikuláš); no paid packs at launch, Pro works in every country (OQ-70).
- **Tests (write first):** SQL tests for a full Czech round and an Czech day next to the Swedish and Romanian ones.
- **Definition of Done:** §14.7

### BJ-433 · Czech app text, web pages and store listing

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-432
- **Requirements:** FR-001, FR-161, FR-162, LEG-1
- **Labels:** i18n, docs, legal · **Track:** APP+DOCS
- **Description:** As a player in Czechia, I want the app, privacy policy and store page in Czech, so I understand everything.
- **Acceptance criteria:**
  1. `app/src/i18n/cs.ts` complete (checked by `npm run check:i18n`), with 🇨🇿 in the language picker; a native speaker has reviewed it (owner task).
  2. Privacy policy and terms in Czech under `web/`; `docs/store/listing-cs.md` within the Play limits; the country is enabled in the registry.
- **Tests (write first):** i18n completeness check for `cs`; `check-web` and `check-docs` cover the Czech pages and listing; app switch test to Česko.
- **Definition of Done:** §14.7

### BJ-434 · Greek rooms in the core rules

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-425
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, protocol · **Track:** CORE+DB
- **Description:** As a player in Greece, I want rooms played in Greek, so letters and answers follow the rules people know from "Κατηγορίες / Όνομα, ζώο, πράγμα".
- **Acceptance criteria:**
  1. The registry gets `el` (🇬🇷 Ελλάδα, Europe/Athens) with the letter pool and folding proposed in OQ-95 for the Greek alphabet with tonos and diaeresis (ά έ ή ί ό ύ ώ ϊ ϋ ΐ ΰ) and final ς.
  2. Greek answers compare by the OQ-95 rule in TS and SQL; the first-letter rule and the letter draw use the same table.
  3. The answer keyboard hint and the "diacritics optional" reminder follow the rule.
- **Tests (write first):** Greek normalisation, first-letter and letter-draw vectors in TS and SQL.
- **Definition of Done:** §14.7

### BJ-435 · Greek dictionaries

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-434
- **Requirements:** CNT-1, CNT-2, CNT-3, FR-162
- **Labels:** content · **Track:** CONTENT
- **Description:** As a player in Greece, I want common answers recognised, so validation is fast and fair.
- **Acceptance criteria:**
  1. Recorded Wikidata queries (BJ-422/423 pattern) for localities, waters, world cities, countries, capitals, dog breeds, sports, colours and species (Greek Wikipedia titles, QLever); official place lists from ELSTAT settlement lists and Wikidata where the licence allows.
  2. First names from Wikidata given names (no open national statistics found); occupations from ESCO in Greek (CC BY 4.0, BJ-414 pattern).
  3. Hand lists for everyday categories (food, drinks, clothes, body parts, instruments, vehicles) reviewed by a native speaker; a profanity list for chat and nicknames.
  4. Bundles, SQL seed, licences and parity vectors updated; the size budget holds.
- **Tests (write first):** Pipeline tests for the Greek seeds and queries; content tests for known words and sizes.
- **Definition of Done:** §14.7

### BJ-436 · Greek rooms, daily challenge and seasons on the server

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-435
- **Requirements:** FR-010, FR-070, FR-071, FR-122, FR-162
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a host in Greece, I want Greek rooms and a Greek daily challenge, so I play and compete with people in my country.
- **Acceptance criteria:**
  1. `create_room` and the daily challenge accept `el` with the Greek library, dictionaries and profanity list; the Greek day starts at midnight Europe/Athens.
  2. Greek seasonal sets (Πάσχα, 25η Μαρτίου, 28η Οκτωβρίου, Χριστούγεννα); no paid packs at launch, Pro works in every country (OQ-70).
- **Tests (write first):** SQL tests for a full Greek round and an Greek day next to the Swedish and Romanian ones.
- **Definition of Done:** §14.7

### BJ-437 · Greek app text, web pages and store listing

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-436
- **Requirements:** FR-001, FR-161, FR-162, LEG-1
- **Labels:** i18n, docs, legal · **Track:** APP+DOCS
- **Description:** As a player in Greece, I want the app, privacy policy and store page in Greek, so I understand everything.
- **Acceptance criteria:**
  1. `app/src/i18n/el.ts` complete (checked by `npm run check:i18n`), with 🇬🇷 in the language picker; a native speaker has reviewed it (owner task).
  2. Privacy policy and terms in Greek under `web/`; `docs/store/listing-el.md` within the Play limits; the country is enabled in the registry.
- **Tests (write first):** i18n completeness check for `el`; `check-web` and `check-docs` cover the Greek pages and listing; app switch test to Ελλάδα.
- **Definition of Done:** §14.7

### BJ-438 · Hungarian rooms in the core rules

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-425
- **Requirements:** FR-161, FR-162
- **Labels:** i18n, protocol · **Track:** CORE+DB
- **Description:** As a player in Hungary, I want rooms played in Hungarian, so letters and answers follow the rules people know from "Ország, város, fiú, lány".
- **Acceptance criteria:**
  1. The registry gets `hu` (🇭🇺 Magyarország, Europe/Budapest) with the letter pool and folding proposed in OQ-95 for á é í ó ö ő ú ü ű (and the digraphs cs, dz, dzs, gy, ly, ny, sz, ty, zs).
  2. Hungarian answers compare by the OQ-95 rule in TS and SQL; the first-letter rule and the letter draw use the same table.
  3. The answer keyboard hint and the "diacritics optional" reminder follow the rule.
- **Tests (write first):** Hungarian normalisation, first-letter and letter-draw vectors in TS and SQL.
- **Definition of Done:** §14.7

### BJ-439 · Hungarian dictionaries

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-438
- **Requirements:** CNT-1, CNT-2, CNT-3, FR-162
- **Labels:** content · **Track:** CONTENT
- **Description:** As a player in Hungary, I want common answers recognised, so validation is fast and fair.
- **Acceptance criteria:**
  1. Recorded Wikidata queries (BJ-422/423 pattern) for localities, waters, world cities, countries, capitals, dog breeds, sports, colours and species (Hungarian Wikipedia titles, QLever); official place lists from KSH Helységnévtár (localities) where the licence allows.
  2. First names from the official list of permitted first names (Nyelvtudományi Kutatóközpont) and Wikidata; occupations from ESCO in Hungarian (CC BY 4.0, BJ-414 pattern).
  3. Hand lists for everyday categories (food, drinks, clothes, body parts, instruments, vehicles) reviewed by a native speaker; a profanity list for chat and nicknames.
  4. Bundles, SQL seed, licences and parity vectors updated; the size budget holds.
- **Tests (write first):** Pipeline tests for the Hungarian seeds and queries; content tests for known words and sizes.
- **Definition of Done:** §14.7

### BJ-440 · Hungarian rooms, daily challenge and seasons on the server

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 3 SP
- **Status:** DONE
- **Depends on:** BJ-439
- **Requirements:** FR-010, FR-070, FR-071, FR-122, FR-162
- **Labels:** backend, i18n · **Track:** DB
- **Description:** As a host in Hungary, I want Hungarian rooms and a Hungarian daily challenge, so I play and compete with people in my country.
- **Acceptance criteria:**
  1. `create_room` and the daily challenge accept `hu` with the Hungarian library, dictionaries and profanity list; the Hungarian day starts at midnight Europe/Budapest.
  2. Hungarian seasonal sets (Március 15., Húsvét, Augusztus 20., Október 23., Karácsony); no paid packs at launch, Pro works in every country (OQ-70).
- **Tests (write first):** SQL tests for a full Hungarian round and an Hungarian day next to the Swedish and Romanian ones.
- **Definition of Done:** §14.7

### BJ-441 · Hungarian app text, web pages and store listing

- **Type:** Story · **Priority:** Medium · **Phase:** Later · **Estimate:** 5 SP
- **Status:** DONE
- **Depends on:** BJ-440
- **Requirements:** FR-001, FR-161, FR-162, LEG-1
- **Labels:** i18n, docs, legal · **Track:** APP+DOCS
- **Description:** As a player in Hungary, I want the app, privacy policy and store page in Hungarian, so I understand everything.
- **Acceptance criteria:**
  1. `app/src/i18n/hu.ts` complete (checked by `npm run check:i18n`), with 🇭🇺 in the language picker; a native speaker has reviewed it (owner task).
  2. Privacy policy and terms in Hungarian under `web/`; `docs/store/listing-hu.md` within the Play limits; the country is enabled in the registry.
- **Tests (write first):** i18n completeness check for `hu`; `check-web` and `check-docs` cover the Hungarian pages and listing; app switch test to Magyarország.
- **Definition of Done:** §14.7

---

## Phase summary

Keys are listed in a valid build order (each story after all its dependencies; ties by key).

| Phase                       | Stories (build order)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Count   | SP      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------- |
| Phase 0 · Foundations       | BJ-101, BJ-102, BJ-103, BJ-104, BJ-105, BJ-106, BJ-107, BJ-108, BJ-109, BJ-110, BJ-111, BJ-112, BJ-113, BJ-114, BJ-115, BJ-116, BJ-117, BJ-118, BJ-119, BJ-120, BJ-121, BJ-122, BJ-123, BJ-124                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 24      | 60      |
| Phase 1 · MVP (Android, SE) | BJ-130, BJ-132, BJ-133, BJ-135, BJ-136, BJ-140, BJ-150, BJ-155, BJ-156, BJ-157, BJ-141, BJ-159, BJ-158, BJ-170, BJ-154, BJ-171, BJ-173, BJ-174, BJ-175, BJ-176, BJ-183, BJ-190, BJ-191, BJ-200, BJ-201, BJ-217, BJ-230, BJ-131, BJ-134, BJ-172, BJ-202, BJ-210, BJ-211, BJ-180, BJ-181, BJ-182, BJ-192, BJ-212, BJ-213, BJ-214, BJ-215, BJ-216, BJ-232, BJ-151, BJ-152, BJ-153, BJ-220, BJ-231, BJ-233, BJ-221, BJ-222, BJ-234, BJ-240, BJ-250, BJ-251, BJ-252, BJ-253, BJ-235, BJ-260, BJ-203, BJ-204, BJ-261, BJ-262, BJ-263, BJ-270, BJ-271, BJ-280, BJ-300, BJ-301, BJ-302, BJ-303, BJ-304, BJ-305, BJ-310, BJ-311, BJ-312, BJ-313, BJ-314, BJ-315, BJ-316, BJ-317, BJ-318, BJ-319, BJ-320, BJ-321, BJ-322, BJ-323, BJ-330, BJ-331, BJ-332, BJ-333, BJ-334, BJ-335, BJ-336, BJ-346, BJ-347, BJ-348, BJ-349, BJ-350, BJ-352, BJ-353, BJ-363, BJ-364, BJ-366, BJ-369, BJ-370, BJ-371, BJ-372, BJ-373, BJ-374, BJ-375, BJ-376, BJ-377, BJ-378, BJ-379, BJ-380, BJ-381, BJ-382, BJ-383, BJ-384, BJ-385, BJ-386, BJ-387, BJ-388, BJ-389, BJ-390, BJ-391, BJ-392, BJ-393, BJ-394, BJ-395, BJ-396, BJ-397, BJ-398, BJ-399, BJ-400, BJ-401, BJ-402, BJ-403, BJ-404, BJ-405, BJ-406, BJ-407, BJ-408, BJ-409, BJ-410, BJ-411, BJ-412, BJ-414, BJ-415, BJ-416, BJ-417, BJ-418, BJ-419, BJ-420, BJ-421, BJ-422, BJ-423, BJ-424, BJ-442, BJ-443, BJ-444, BJ-445, BJ-446, BJ-447, BJ-448, BJ-449, BJ-450, BJ-455, BJ-456, BJ-457, BJ-458, BJ-459, BJ-460, BJ-461, BJ-462, BJ-463, BJ-464, BJ-465, BJ-466, BJ-467, BJ-468, BJ-469, BJ-470, BJ-471, BJ-472, BJ-473, BJ-474, BJ-475, BJ-476, BJ-477, BJ-478, BJ-479, BJ-480, BJ-481, BJ-482, BJ-483, BJ-484, BJ-485, BJ-486, BJ-487, BJ-488, BJ-489, BJ-490, BJ-491, BJ-492 | 206     | 419     |
| Phase 1.1                   | BJ-137, BJ-142, BJ-184, BJ-205, BJ-206, BJ-272, BJ-281, BJ-337, BJ-338, BJ-339, BJ-345, BJ-451, BJ-452, BJ-453, BJ-454                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 15      | 37      |
| Phase 2                     | BJ-218, BJ-219, BJ-223, BJ-160, BJ-241, BJ-282, BJ-285, BJ-286, BJ-287, BJ-290, BJ-340, BJ-341, BJ-342, BJ-343, BJ-344, BJ-351, BJ-354, BJ-355, BJ-356, BJ-357, BJ-358, BJ-359, BJ-360, BJ-361, BJ-362, BJ-365, BJ-367, BJ-368                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 28      | 104     |
| Later                       | BJ-413, BJ-425, BJ-426, BJ-427, BJ-428, BJ-429, BJ-430, BJ-431, BJ-432, BJ-433, BJ-434, BJ-435, BJ-436, BJ-437, BJ-438, BJ-439, BJ-440, BJ-441                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 18      | 71      |
| **Total**                   |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | **291** | **691** |

## Traceability matrix

Every requirement ID in `docs/PRD.md` mapped to the stories that implement or verify it: 78 FR, 50 NFR, 7 LEG and 5 CNT IDs, **140 in total, 100 % covered**. Ranges such as NFR-ACC-1..5 are expanded to individual IDs.

### Functional requirements

| ID     | Requirement (short)                                                      | Phase     | Stories                                        |
| ------ | ------------------------------------------------------------------------ | --------- | ---------------------------------------------- |
| FR-001 | The first launch shows max 3 short intro cards (how to play), skippable. | MVP       | BJ-133                                         |
| FR-002 | The player chooses a nickname (2–16 chars, profanity-filtered, unique w… | MVP       | BJ-131, BJ-132, BJ-134, BJ-151                 |
| FR-003 | No sign-up needed: an anonymous account is created silently (Supabase a… | MVP       | BJ-130                                         |
| FR-004 | Optional account linking (Google; Apple when iOS ships) to keep Pro and… | v1.1      | BJ-137                                         |
| FR-005 | Age confirmation on first launch ("Jag är 13 år eller äldre"). If the p… | MVP, v2   | BJ-135, BJ-160                                 |
| FR-006 | An analytics/crash-reporting consent dialog (accept / decline / read mo… | MVP       | BJ-136                                         |
| FR-010 | The home screen has: Skapa rum (create room) · Gå med (join with code)…  | MVP       | BJ-140                                         |
| FR-011 | Deep links https://<domain>/r/<CODE> and bokstavsjakt://r/<CODE> open t… | 0, MVP    | BJ-120, BJ-141                                 |
| FR-012 | "Senaste rum" (recent rooms) lists the last 5 rooms for quick rejoin wh… | v1.1      | BJ-142                                         |
| FR-020 | Create room with settings: max players (2–10 free; up to 50 with Pro),…  | 0, MVP    | BJ-112, BJ-150, BJ-156                         |
| FR-021 | A room gets a 6-character join code from an unambiguous alphabet (no 0/… | 0, MVP    | BJ-112, BJ-150                                 |
| FR-022 | Join by code, link or QR code (the app shows the QR code in the lobby).… | MVP       | BJ-151, BJ-157                                 |
| FR-023 | The lobby shows players (avatar, nickname, host crown, Pro badge if any… | MVP       | BJ-158                                         |
| FR-024 | Host controls: change settings in the lobby, kick a player (with an opt… | MVP       | BJ-152, BJ-158                                 |
| FR-025 | Host migration: if the host disconnects for > 30 s, the longest-present… | MVP       | BJ-153, BJ-319                                 |
| FR-026 | Late join: a player may join mid-game. They enter at the next LETTER_RE… | MVP       | BJ-154                                         |
| FR-027 | Reconnect: a player who drops (network, app in background) can rejoin w… | MVP       | BJ-151, BJ-153                                 |
| FR-028 | A room with a Pro host can hold up to 50 players. Other players in the…  | 0, MVP    | BJ-112, BJ-150, BJ-156, BJ-158, BJ-262         |
| FR-029 | Public rooms / quick play with strangers: a list of open public rooms a… | MVP, v2   | BJ-160, BJ-331                                 |
| FR-030 | A letter-reveal animation, then an answer screen with one input per cat… | MVP       | BJ-173, BJ-174                                 |
| FR-031 | Inputs auto-advance to the next category on "Nästa" (keyboard return).…  | MVP       | BJ-174                                         |
| FR-032 | Answers are saved locally on every change, so an app crash or restart w… | MVP       | BJ-175                                         |
| FR-033 | Answers are sent to the server once, when the round ends (STOPP or time… | MVP       | BJ-172                                         |
| FR-034 | When someone presses STOPP, all players see who stopped ("Alex tryckte…  | MVP       | BJ-171, BJ-176                                 |
| FR-035 | Players who did not submit (disconnected) score 0 for that round but st… | MVP       | BJ-172                                         |
| FR-040 | A review screen per category, as §6.6: grouped duplicates, a "✓ Känt or… | MVP       | BJ-180, BJ-183                                 |
| FR-041 | A player's reports for one category screen are sent in one request when… | MVP       | BJ-181, BJ-183                                 |
| FR-042 | After each category, the outcome shows briefly (valid / invalid with re… | MVP       | BJ-183                                         |
| FR-043 | Host override per answer when enabled (§6.6).                            | v1.1      | BJ-184                                         |
| FR-050 | The round results screen shows each player's round points, total points… | MVP       | BJ-190                                         |
| FR-051 | The game-over screen shows a podium, a full leaderboard, "Spela igen" (… | MVP       | BJ-191                                         |
| FR-052 | Scoring follows §6.7 exactly and is computed server-side. Clients only…  | 0, MVP    | BJ-110, BJ-182                                 |
| FR-060 | A built-in Swedish category library (≥ 120) grouped in themes, with sea… | MVP       | BJ-200, BJ-201                                 |
| FR-061 | Custom categories: free hosts ≤ 3 per room; Pro unlimited. Profanity-fi… | 0, MVP    | BJ-112, BJ-150, BJ-202                         |
| FR-062 | Saved category sets (Pro): save, name, edit and reuse sets; up to 50 se… | MVP       | BJ-203, BJ-204                                 |
| FR-063 | Category packs (paid content, §8): themed sets with dictionary support,… | v1.1      | BJ-205                                         |
| FR-064 | Seasonal event sets, free for a limited time (Melodifestivalen in Feb–M… | v1.1      | BJ-206                                         |
| FR-070 | Dagens utmaning (daily challenge): the same letter and 8 categories for… | MVP       | BJ-212, BJ-213                                 |
| FR-071 | Daily challenge scoring: an answer is valid if it is in the category di… | MVP       | BJ-212, BJ-213                                 |
| FR-072 | Daily leaderboard: national top 100, your own rank, and a friends list…  | MVP       | BJ-214                                         |
| FR-073 | Streak counter (consecutive days played) with a gentle reminder notific… | MVP       | BJ-215                                         |
| FR-074 | Öva själv (solo practice): pick categories and time, play offline again… | MVP       | BJ-216                                         |
| FR-075 | Share card: after a game or a daily challenge, generate an image or emo… | MVP       | BJ-217                                         |
| FR-076 | Bots (computer opponents) for solo play using dictionary answers, with…  | v2        | BJ-218                                         |
| FR-077 | Pass-and-play on one device.                                             | v2        | BJ-219                                         |
| FR-080 | Chat modes (host setting): _Av_ (off) · _Snabbfraser_ (quick phrases on… | MVP       | BJ-135, BJ-220, BJ-221, BJ-331                 |
| FR-081 | Quick phrases (≥ 20, Swedish, e.g. "Snyggt!", "Det där räknas inte 😅",… | MVP       | BJ-220, BJ-222                                 |
| FR-082 | Free-text chat: max 120 chars per message, profanity filter, rate limit… | MVP       | BJ-221, BJ-222                                 |
| FR-083 | Chat messages are ephemeral: broadcast only, never stored, except a sna… | MVP       | BJ-221                                         |
| FR-084 | A friends list with invite notifications.                                | v2        | BJ-223                                         |
| FR-090 | A Swedish and English profanity filter applied to nicknames, custom cat… | MVP       | BJ-131, BJ-172, BJ-202, BJ-230                 |
| FR-091 | Report player (nickname, chat, behaviour) with a reason. The report sto… | MVP       | BJ-231                                         |
| FR-092 | Block / mute: a muted player's chat is hidden for you. A blocked player… | MVP       | BJ-151, BJ-222, BJ-232                         |
| FR-093 | Auto-actions: a user with ≥ 3 distinct-reporter reports in 24 h is chat… | MVP       | BJ-233                                         |
| FR-094 | An admin review path: a minimal protected admin screen or SQL views plu… | MVP       | BJ-234                                         |
| FR-095 | Contact and support e-mail published in the app and the store listing.   | 0, MVP    | BJ-120, BJ-235, BJ-253, BJ-302                 |
| FR-100 | Opt-in push notifications: a daily challenge reminder (once per day, at… | MVP       | BJ-240                                         |
| FR-101 | A room invite push from a friend.                                        | v2        | BJ-241                                         |
| FR-110 | Settings: nickname/avatar, language (Svenska / English), sound, music,…  | MVP       | BJ-250, BJ-333                                 |
| FR-111 | Delete my data: removes the profile, stats, saved sets and reports auth… | MVP       | BJ-251                                         |
| FR-112 | Export my data as JSON via the share sheet.                              | MVP       | BJ-252                                         |
| FR-113 | "Om appen": version, privacy policy, terms, licences/attributions (LEG-… | MVP       | BJ-253                                         |
| FR-120 | A store screen with Pro (one-time) and category packs; prices loaded fr… | MVP       | BJ-261                                         |
| FR-121 | The Pro entitlement unlocks: rooms up to 50 players, unlimited custom c… | MVP, v1.1 | BJ-203, BJ-204, BJ-206, BJ-262                 |
| FR-122 | "Återställ köp" (restore purchases).                                     | MVP       | BJ-261                                         |
| FR-123 | Entitlements are verified server-side (store receipt → webhook → entitl… | MVP, v1.1 | BJ-150, BJ-202, BJ-203, BJ-205, BJ-260, BJ-262 |
| FR-124 | No purchase prompts during a round, during validation, or on the podium… | MVP       | BJ-156, BJ-202, BJ-204, BJ-263, BJ-332         |
| FR-130 | Profile stats: games played, wins, average points per round, best round… | MVP       | BJ-270, BJ-271                                 |
| FR-131 | Pro extended stats: per-category success rate, rarest valid answers, he… | v1.1      | BJ-272                                         |
| FR-140 | Android (Google Play, Sweden first; EU availability allowed).            | 0, MVP    | BJ-117, BJ-280, BJ-334, BJ-335                 |
| FR-141 | iOS (App Store), the same codebase.                                      | v1.1      | BJ-281                                         |
| FR-142 | Web version (Expo web) so guests can join a room from a browser link wi… | v2        | BJ-282                                         |
| FR-150 | A teacher creates a class room (up to 35) with a large "projector view"… | v2        | BJ-285                                         |
| FR-151 | Chat is forced off. School-safe category packs (geografi, NO, SO, engel… | v2        | BJ-286                                         |
| FR-152 | School licence purchase (per school per year) via an invoice or web che… | v2        | BJ-287                                         |
| FR-160 | All UI strings are in i18n files (sv default, en second). No hard-coded… | 0, MVP    | BJ-119, BJ-330                                 |
| FR-161 | Alphabets, letter pools, normalisation folding rules, dictionaries and…  | 0, v2     | BJ-104, BJ-290                                 |
| FR-162 | Romanian (ț/ș/ă/â/î handling, a Romanian library) as the second market.  | v2        | BJ-290, BJ-351                                 |

### Non-functional requirements

| ID          | Requirement (short)                                                      | Phase  | Stories                                |
| ----------- | ------------------------------------------------------------------------ | ------ | -------------------------------------- |
| NFR-PERF-1  | State transitions (STOPP → all clients see grace overlay) reach clients… | MVP    | BJ-159, BJ-176, BJ-314                 |
| NFR-PERF-2  | Cold start to an interactive home screen in ≤ 3 s on a mid-range Androi… | MVP    | BJ-322                                 |
| NFR-PERF-3  | 60 fps during answering and review on mid-range devices. No jank when 5… | MVP    | BJ-158, BJ-174, BJ-183, BJ-322         |
| NFR-PERF-4  | A room of 50 players completes a full round (answers, 8 review screens,… | MVP    | BJ-312, BJ-314                         |
| NFR-PERF-5  | App download size ≤ 40 MB (Android App Bundle per-device download). Dic… | MVP    | BJ-210, BJ-280                         |
| NFR-SCALE-1 | Message budget design: no per-keystroke or per-second messages. Timers…  | MVP    | BJ-159, BJ-172, BJ-181                 |
| NFR-SCALE-2 | The design stays within the Supabase free plan (verify current limits a… | MVP    | BJ-312                                 |
| NFR-SCALE-3 | A usage dashboard (SQL view, with a scheduled job writing a daily usage… | MVP    | BJ-311                                 |
| NFR-SCALE-4 | Rooms, rounds and answers are deleted 24 h after a game ends. Only aggr… | MVP    | BJ-310                                 |
| NFR-REL-1   | No lost answers: local persistence (FR-032), plus a submission retried…  | MVP    | BJ-172, BJ-175                         |
| NFR-REL-2   | Automatic reconnect with exponential backoff. The room state is re-fetc… | MVP    | BJ-155, BJ-159                         |
| NFR-REL-3   | The server tolerates duplicate or out-of-order requests: all mutations…  | MVP    | BJ-155, BJ-170, BJ-181                 |
| NFR-REL-4   | A room never gets stuck: any client can call advance_room, and a schedu… | MVP    | BJ-319                                 |
| NFR-REL-5   | Crash-free sessions ≥ 99.5 % (measured with consented crash reporting).  | MVP    | BJ-321, BJ-335                         |
| NFR-REL-6   | A minimum supported version check: the server can tell old clients to u… | MVP    | BJ-304, BJ-332                         |
| NFR-REL-7   | Free-plan pause risk: Supabase free projects pause after a period of in… | MVP    | BJ-212                                 |
| NFR-SEC-1   | Row Level Security on every table, deny by default. Clients read only w… | 0, MVP | BJ-115, BJ-316                         |
| NFR-SEC-2   | Server-authoritative game: the letter draw, deadlines, answer acceptanc… | MVP    | BJ-150, BJ-170, BJ-172, BJ-212, BJ-316 |
| NFR-SEC-3   | Answers of other players are not readable before the round's COLLECTING… | MVP    | BJ-172, BJ-316                         |
| NFR-SEC-4   | Room passwords are stored hashed (bcrypt/argon2 via pgcrypto). Join att… | MVP    | BJ-150, BJ-151, BJ-316                 |
| NFR-SEC-5   | Rate limits on room creation (10/hour/user), chat (FR-082), reports (20… | MVP    | BJ-150, BJ-151, BJ-221, BJ-231, BJ-316 |
| NFR-SEC-6   | Secrets (service role key, webhook secret, store keys) live only in Git… | 0, MVP | BJ-102, BJ-124, BJ-316                 |
| NFR-SEC-7   | The purchase webhook verifies its shared secret. Entitlement changes ar… | MVP    | BJ-260, BJ-316                         |
| NFR-SEC-8   | A dependency audit runs in CI (npm audit plus a gate script; any accept… | 0, MVP | BJ-102, BJ-316                         |
| NFR-SEC-9   | Input validation with schemas (e.g. zod) on every client→server payload… | 0, MVP | BJ-113, BJ-159, BJ-316                 |
| NFR-PRIV-1  | Collect only: anonymous user ID, nickname, avatar, age-confirmation fla… | MVP    | BJ-130, BJ-317, BJ-334                 |
| NFR-PRIV-2  | Analytics and crash reporting only after consent (FR-006). IP addresses… | MVP    | BJ-136, BJ-317                         |
| NFR-PRIV-3  | Retention: game content 24 h after game end; chat never stored (FR-083)… | MVP    | BJ-251, BJ-310, BJ-317                 |
| NFR-PRIV-4  | The privacy policy (sv/en) is hosted on GitHub Pages and linked from th… | 0, MVP | BJ-120, BJ-317                         |
| NFR-PRIV-5  | Data export and deletion (FR-111/112) are covered by integration tests.  | MVP    | BJ-251, BJ-252, BJ-317                 |
| NFR-ACC-1   | Every interactive element has a screen-reader label (TalkBack/VoiceOver… | MVP    | BJ-315                                 |
| NFR-ACC-2   | Text contrast ≥ 4.5:1 (≥ 3:1 for large text). Never rely on colour alon… | 0, MVP | BJ-118, BJ-123, BJ-183, BJ-315         |
| NFR-ACC-3   | Supports system font scaling up to 200 % without clipping critical UI.   | MVP    | BJ-315                                 |
| NFR-ACC-4   | A reduced-motion setting is respected (no letter-reveal spin, shorter a… | MVP    | BJ-133, BJ-173, BJ-315                 |
| NFR-ACC-5   | Timers: an accessibility option for longer review timers is available t… | MVP    | BJ-315                                 |
| NFR-COMP-1  | Android: the minimum API level supported by the chosen Expo SDK. Target… | 0, MVP | BJ-117, BJ-280                         |
| NFR-COMP-2  | Phones 5"–7" portrait. Tablets supported in portrait (landscape: v2).    | MVP    | BJ-280                                 |
| NFR-COMP-3  | Swedish keyboard input including å/ä/ö, auto-correct allowed, and no lo… | MVP    | BJ-174                                 |
| NFR-MAINT-1 | TypeScript strict everywhere. ESLint with zero warnings. Prettier forma… | 0      | BJ-102, BJ-117                         |
| NFR-MAINT-2 | Test coverage 100 % (statements, branches, functions, lines) for game-c… | 0      | BJ-114                                 |
| NFR-MAINT-3 | Clear module boundaries: packages/game-core (pure rules, no I/O) · app/… | 0      | BJ-102, BJ-117                         |
| NFR-MAINT-4 | Architectural decisions recorded as ADRs in docs/adr/NNNN-title.md.      | 0      | BJ-101, BJ-103                         |
| NFR-MAINT-5 | No new dependency without a recorded reason (licence, size, maintenance… | 0      | BJ-102                                 |
| NFR-MAINT-6 | An unused-exports and dead-code check in CI.                             | 0      | BJ-102                                 |
| NFR-OBS-1   | Consented product analytics (e.g. PostHog free tier, EU host) with a do… | MVP    | BJ-136                                 |
| NFR-OBS-2   | Crash reporting (e.g. Sentry free tier) with PII scrubbing; consented.   | MVP    | BJ-321                                 |
| NFR-OBS-3   | Server logs for function errors; a weekly health summary job (open room… | MVP    | BJ-320                                 |
| NFR-COST-1  | Monthly infrastructure cost $0 at MVP scale. Every service used must ha… | MVP    | BJ-313                                 |
| NFR-COST-2  | Any change that could create a bill (a new service, a paid tier, a usag… | MVP    | BJ-313                                 |
| NFR-COST-3  | No runtime AI/LLM calls. No paid APIs.                                   | MVP    | BJ-313                                 |

### Legal and compliance

| ID    | Requirement (short)                                                      | Phase  | Stories                                                        |
| ----- | ------------------------------------------------------------------------ | ------ | -------------------------------------------------------------- |
| LEG-1 | GDPR: data minimisation, a lawful basis per purpose, a privacy policy i… | 0, MVP | BJ-120, BJ-251, BJ-252, BJ-317                                 |
| LEG-2 | Age: age rating 13+. No profiling of minors. Analytics only after conse… | MVP    | BJ-135, BJ-136, BJ-317, BJ-334                                 |
| LEG-3 | User-generated content (nicknames, answers, custom categories, chat): t… | MVP    | BJ-131, BJ-202, BJ-221, BJ-230, BJ-231, BJ-232, BJ-234, BJ-235 |
| LEG-4 | Purchases: via the store billing systems only. Prices shown include Swe… | MVP    | BJ-260, BJ-261, BJ-334                                         |
| LEG-5 | IP: original name, art, sounds and copy (§1.1). All third-party content… | 0, MVP | BJ-121, BJ-132, BJ-210, BJ-253, BJ-333                         |
| LEG-6 | Accessibility: target WCAG 2.1 AA for in-app UI (see NFR-ACC). Microent… | MVP    | BJ-315                                                         |
| LEG-7 | Name check: before the store submission, check the final name in the Sw… | MVP    | BJ-300                                                         |

### Content

| ID    | Requirement (short)                                                      | Phase  | Stories        |
| ----- | ------------------------------------------------------------------------ | ------ | -------------- |
| CNT-1 | dictionaries are built by a reproducible content pipeline (Python or No… | MVP    | BJ-210         |
| CNT-2 | bundles ship inside the app (no runtime download in MVP) and are also l… | MVP    | BJ-211         |
| CNT-3 | every bundle records source, licence, retrieval date and item count. do… | 0, MVP | BJ-121, BJ-210 |
| CNT-4 | a size budget of ≤ 6 MB total compressed dictionaries in the app bundle… | MVP    | BJ-210         |
| CNT-5 | a profanity and sensitive-term filter is applied to dictionary content…  | MVP    | BJ-210, BJ-230 |
