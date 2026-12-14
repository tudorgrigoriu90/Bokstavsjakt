# Bokstavsjakt: Product Requirements Document (PRD)

> **A real-time Swedish categories word game ("Stad, land") for friends, families and classes.**

| Field | Value |
|---|---|
| Document | Product Requirements Document (PRD) |
| Version | 1.2 (as built, before launch) |
| Date | 2026-12-11 |
| Owner / Director | Product owner (human): business decisions, accounts, store submission, legal sign-off |
| Builder | Claude Code: all build work (code, schema, content pipeline, tests, docs) |
| Status | Built; feature freeze for audit fixes (§1.2) |
| Working title | **Bokstavsjakt** ("the letter hunt"). Display name **Kubi** since 2026-12-05 (OQ-62); internal ids keep `bokstavsjakt` until the trademark check (BJ-300). |

---

## 0. How to use this document (instructions for Claude Code)

1. Read the whole document before writing any code.
2. Turn it into a Jira-style backlog in **`docs/BACKLOG.md`**, following the format in **§20**. Every requirement ID (`FR-…`, `NFR-…`) must be covered by at least one story. Add a traceability table at the end of the backlog.
3. The backlog is the source of truth for what to build and in what order. Work top to bottom, **one story at a time**, by its key.
4. Follow the development rules in **§14** without exception: TDD, trunk-based work on `main`, CI green before push, cost ≈ $0.
5. When a requirement here is ambiguous or contradicts reality (a free-tier limit, a licence, a store rule), do not guess silently. Record the question in `docs/OPEN-QUESTIONS.md`, choose the safest reversible option, and note it in the commit body.
6. Keep `docs/` true to the shipped code. Update this PRD (bump the version and add a changelog row) when the build teaches us something.

---

## 1. Summary

**Bokstavsjakt** is a mobile party game in the "Stad, land, flod" genre (also known as *Stadt Land Fluss*, *Țări, orașe, ape* or *Categories*). It is built **for the Swedish market**: Swedish language, Swedish letters (Å, Ä, Ö), Swedish categories and Swedish culture.

How a round works:
1. A letter is drawn.
2. Every player fills in one answer per category ("Stad", "Djur", "Artist" …) starting with that letter, before time runs out or someone presses **STOPP**.
3. Players review each other's answers. Every answer counts as valid **unless reported**.
4. Points are awarded: 10 for a unique answer, 5 for a shared one, 0 for an invalid or empty one.

**Benchmark:** the proven product in this genre is *StopotS* (Brazil, ~14M Android installs, 4.4★) and *Stop* (Fanatee). Neither supports Swedish. The Swedish-titled competitors found in the stores (Onmobio's "Letter Rush", released Sept 2026, ~2.3k installs; "Stad och land med vänner") are small and new, and Onmobio's list of language packs does not include Swedish. **Nobody owns the Swedish market.**

We match the benchmark on the core (big rooms, custom categories, password rooms, player validation, chat, live scoreboard). We win on:
- **Real Swedish:** correct å/ä/ö handling, Swedish dictionaries, tolerant spelling matching.
- **Swedish content:** category packs for Melodifestivalen, Allsvenskan/SHL, landskap/kommuner, svensk mat; seasonal events.
- **Clean play:** **no ads, ever**. Fair one-time pricing.
- **Later (v2):** school class mode, web play, bots, Romanian and other Nordic languages.

### 1.1 IP and originality constraint (hard requirement)
The *genre and mechanics* (a letter, categories, a stop button, peer review) are a public-domain parlour game and may be used freely. We must **not** copy any specific product's identity:
- no StopotS/Stop names, logos, mascots, avatars, artwork, sounds, colour scheme, screen layouts or marketing text
- original name, original visual design, original avatar set, original copy
- store listings must not mention competitor names (also an app-store policy risk)


### 1.2 What was built, and owner decisions (v1.2, 2026-12-11)

This PRD was written before the build. Where the build or the owner changed the plan, this section
is the current intent and wins over older text below.

- **Brand:** the app is shown as **Kubi** (mascot: Kubi the letter cube). Internal ids still say
  Bokstavsjakt (OQ-62).
- **Romania is built, not v2:** Romanian UI, Romanian rooms (ă, â, î, ș, ț are letters of their
  own, like Å/Ä/Ö), Romanian dictionaries and category library, a daily challenge per country, and
  Romanian web pages (BJ-351 to BJ-361). FR-162 is MVP.
- **Web is built:** the same app runs in the browser (Expo web, BJ-282) next to the Android app;
  iOS is not built (owner, D2).
- **Public rooms, Snabbspel, bots, pass-and-play, friends and invites are built** behind flags;
  pass-and-play is also reachable from Home (BJ-418). D8 and FR-077 are therefore MVP.
- **Kubi Club** (subscription, ADR 0009) is built next to one-time Pro and packs (§8.2, §8.3).
  G4 now reads: one-time Pro, optional packs and an optional Club subscription; never ads.
  Extended statistics come with Pro **or** Club. Club is offered in the store screen and next to
  the Club features (leagues, Wrapped), never during a round, validation or the podium (FR-124).
  Club is behind the `club` flag until its store products exist, and stays active for 24 h of
  billing retry (BJ-406).
- **Owner decisions of 2026-12-10** (audit, `PROJECT_AUDIT_REPORT.md`): feature freeze for audit
  fixes until a real game has been played on two phones (OQ-85); free-text chat and the school
  packs are hidden at launch (OQ-86); the under-13 path stays, with telemetry off, no public rooms
  and no free text from strangers (OQ-87); each review tap is sent at once (OQ-88, §6.6); host
  timeout 90 s (OQ-76); typo tolerance only for swapped neighbours and Å/Ä/Ö ↔ A/O (OQ-89);
  backups later (OQ-90); invite links get an own domain, not bought yet (OQ-91).
- **Decisions of 2026-12-11:** the daily leaderboard is live during the day and final at midnight
  (BJ-415, OQ-94); a fourth STOPP rule *Först klar* (BJ-416, §6.3); each answer in the review has a
  Google search link that opens in a new tab (BJ-417); pass-and-play on Home (BJ-418).

---

## 2. Goals, non-goals and success metrics

### 2.1 Goals
- **G1:** Ship an Android MVP in Swedish that a group of friends can play together within 60 seconds of installing.
- **G2:** Be the highest-rated categories game in the Swedish Google Play store (target ≥ 4.5★).
- **G3:** Run at **≈ $0/month** infrastructure cost until revenue covers any upgrade (see §16).
- **G4:** Reach sustainable revenue through a one-time **Pro** unlock, optional category packs and the optional **Kubi Club** subscription (§1.2, §8.2). No ads.
- **G5:** Build the codebase so new languages (Romanian, Norwegian, Danish, Finnish-Swedish) are content additions, not rewrites.

### 2.2 Non-goals (MVP)
- No ads, no loot boxes, no paid currency, no gambling or real-money stakes.
- Public matchmaking with strangers ships behind the `publicRooms` flag; the owner turns it on (§1.2).
- No iOS at MVP launch, unless the Director decides otherwise (§19). The code must stay iOS-ready.
- No AI or LLM features at runtime (they cost per call).

### 2.3 Success metrics (KPIs)
| KPI | Target (90 days after launch) |
|---|---|
| Store rating (SE) | ≥ 4.5★ |
| Crash-free sessions | ≥ 99.5 % |
| Day-1 / Day-7 retention | ≥ 35 % / ≥ 15 % |
| Rooms with ≥ 3 players / all rooms | ≥ 60 % |
| Invite-link conversion (link opened → joined room) | ≥ 40 % |
| Pro conversion (of monthly active users) | ≥ 3 % |
| Infra cost | $0 / month (alert at any non-zero bill) |

Metrics are measured only with consented, privacy-friendly analytics (§11.9).

---

## 3. Target users and personas

| Persona | Description | Key needs |
|---|---|---|
| **Kompisgänget** (friend group, 16–35) | Plays in the evening, on Discord or at a party | Fast room creation, big rooms, custom/funny categories, chat, rematch |
| **Familjen** (family, kids 10+ with parents) | Car trips, holidays, at the summer cottage | Simple UI, safe chat (off or quick phrases), short rounds, family-friendly categories |
| **Läraren** (teacher, years 4–9), v2 | Uses it as a classroom warm-up on the projector | Class room for 30, no free chat, school categories, no accounts for pupils |
| **Kollegorna** (office), v2 | After-work or the Christmas party | 20–50 players, a host screen, themed packs |
| **Språkinläraren** (Swedish learner, SFI), v2 | Practises vocabulary | Solo practice, hints, easier letters |

Age rating target: **13+** (Sweden's digital consent age is 13). Free-text chat must be off by default in rooms and controlled by the host (§7.9).

---

## 4. Market and competition

| Product | Strengths | Weaknesses for Sweden |
|---|---|---|
| StopotS (Gartic, BR) | 50-player rooms, custom categories, password rooms, report-based validation, chat, web + apps | No Swedish UI or content. Ads. |
| Stop (Fanatee) | Polished, big install base | No Swedish. Turn-based and less social. |
| Letter Rush / "Stad, land, flod: ordspel" (Onmobio) | Bots, pass-and-play, daily challenge, campaign, 21 language packs | Swedish not among its language packs; ~2.3k installs; ads plus coins |
| Stadt Land Fluss Live (MODEX) | No ads, 20-player rooms | German-oriented, ~76 installs |
| Stad och land med vänner | Swedish | Small, unrated |

**Positioning statement:** *"Det svenska Stad, land, flod-spelet: spela med upp till 50 vänner, gör egna kategorier, inga reklamavbrott."* ("The Swedish Stad, land, flod game: play with up to 50 friends, make your own categories, no ad breaks.")

**App Store Optimisation (ASO) keywords** (Swedish store listing): stad land flod, stad land, ordspel, sällskapsspel, spel med vänner, kategorispel, festspel, frågesport, partyspel, bokstavsspel.

---

## 5. Legal, compliance and policy requirements

| ID | Requirement |
|---|---|
| LEG-1 | **GDPR:** data minimisation, a lawful basis per purpose, a privacy policy in Swedish and English, data export and deletion reachable from Settings at all times, a records-of-processing note in `docs/PRIVACY.md`. |
| LEG-2 | **Age:** age rating 13+. No profiling of minors. Analytics only after consent. No personalised ads (there are no ads at all). |
| LEG-3 | **User-generated content** (nicknames, answers, custom categories, chat): the store policies (Google Play UGC policy, Apple guideline 1.2) require a profanity filter, a report function, block/mute, a way to remove abusive users, and published contact information. All must ship in MVP. |
| LEG-4 | **Purchases:** via the store billing systems only. Prices shown include Swedish VAT. A "Restore purchases" option. No real-money stakes. Swedish gambling law (Spellagen) does not apply. |
| LEG-5 | **IP:** original name, art, sounds and copy (§1.1). All third-party content (dictionaries, fonts, sounds, avatars) must have a licence compatible with commercial use, recorded in `docs/LICENSES.md`, with attribution shown in the app's "Om appen / Licenser" screen. |
| LEG-6 | **Accessibility:** target WCAG 2.1 AA for in-app UI (see NFR-ACC). Microenterprises are exempt from the European Accessibility Act's service obligations, but we follow it anyway as a quality bar. |
| LEG-7 | **Name check:** before the store submission, check the final name in the Swedish trademark register and the EUIPO register (Director task). |

---

## 6. Game rules (canonical specification)

This section is the **single source of truth** for game logic. All rules are implemented as pure, fully tested TypeScript in a shared `game-core` module. Server functions reimplement or call the same rules (§12.4), with shared test vectors.

### 6.1 Alphabet and letter draw
- Swedish alphabet: A–Z plus **Å, Ä, Ö** (29 letters). Å, Ä and Ö are **distinct letters**, not variants of A or O.
- **Default letter pool:** all letters except **Q, W, X, Z** (too few words). Å, Ä and Ö are **included** by default (Åre, älg, Örebro). The host can toggle each letter in the room settings.
- A letter is not drawn twice in the same game until the pool is exhausted.
- The draw is uniform over the remaining pool. It is server-side and uses a cryptographically sound random source.
- A letter-reveal animation lasts ≤ 2 s and is skippable.

### 6.2 Categories
- A room has **3–15 categories** (default 8). Free rooms can use 1 custom category (a taste, BJ-467); Pro hosts have unlimited custom categories and saved category sets (§9).
- A category name is 2–30 characters, passes the profanity filter, and is unique within the room (case-insensitive).
- The built-in Swedish category library contains at least 120 categories in themes (§10.2).

### 6.3 Round timing and the STOPP rule
- **Time presets:** *Snabb* 60 s · *Normal* 90 s (default) · *Lugn* 120 s · *Mycket lugn* 180 s.
- **STOPP rule options:**
  - *Alla fält ifyllda* (default): a player can press STOPP only when all categories are filled.
  - *Halva fälten*: at least half the categories must be filled.
  - *Först klar* (BJ-416): at least one category filled; the first player to press STOPP ends the round for everyone, so speed counts.
  - *Endast tid*: no STOPP button; the round ends when the timer runs out.
- The client sends its answers with STOPP and the server counts the filled ones (BJ-390); a STOPP that breaks the rule is refused.
- When STOPP is pressed (or time runs out), the server sets the round deadline to *now*. Clients get a **3 s grace period** to deliver answers already typed. Answers arriving after the deadline plus grace are rejected by the server.
- The server owns time. Clients display a countdown computed from the server's start timestamp and duration. Clients never send timer ticks.

### 6.4 Answer rules
- An answer is trimmed, whitespace is collapsed, and its maximum length is 40 characters.
- **First-letter rule:** after normalisation (§6.5), the answer must begin with the round letter. *Ål* is valid for Å, not for A. *Örebro* is valid for Ö, not for O.
- An empty answer scores 0 and is not shown in validation.
- An answer that breaks the first-letter rule is **automatically invalid** (shown struck through, not reportable).
- Answers in other languages are allowed if the group accepts them (they are not reported).

### 6.5 Normalisation (for comparison only; the original text is always displayed)
1. Unicode NFC, then lower-case (sv-SE locale).
2. Trim, collapse internal whitespace, remove leading and trailing punctuation.
3. Fold **non-Swedish** diacritics: é→e, è→e, ü→u, ø→ö, æ→ä, and so on. **Never** fold å, ä or ö.
4. Remove a leading article for comparison only ("en", "ett", "the"). The first-letter rule
   accepts the round letter with or without the article ("The Who" is valid for T and W, BJ-386).
5. Duplicate matching: two valid answers in the same category are the **same** if their normalised forms are equal, **or** (if both have ≥ 6 characters) they differ by exactly one tolerated typo: one pair of adjacent letters swapped, or one Å/Ä/Ö typed as A/O (owner decision 2026-12-10, OQ-89, BJ-378; other single edits such as "Island" / "Irland" stay different). Examples:
   - "Göteborg" / "Goteborg" → **same**. Normalisation keeps them different (ö is never folded), but the typo tolerance merges them (8 characters, ö typed as o).
   - "Ål" / "Al" → **different**. Short words get no typo tolerance, and they also start with different letters.
   - "Malmö" / "Malmo" → **different**, because 5 characters is below the typo-tolerance length. Players may still report.
   - Test vectors must pin all of these cases.

### 6.6 Validation phase (peer review)
- After each round, players review answers **one category at a time** ("Stad 1/8"). Each screen shows all non-empty answers for that category, with the author's avatar. Identical answers are grouped with a "×N" badge.
- **Valid by default:** every answer counts as valid unless reported. A player taps **Rapportera** on answers they consider wrong. A player cannot report their own answer.
- **Dictionary help:** answers found in the category's dictionary (§10) show a "✓ Känt ord" badge, to speed up review. They can still be reported.
- **Decision rule:** an answer is **invalid** if reports > 50 % of the *eligible reviewers*, meaning the connected players other than the author (BJ-388). In a 2-player room, a single report invalidates. Ties (exactly 50 %) keep the answer valid.
- **Review timer:** 20 s per category (host setting: 10 / 20 / 30 s, or "Värden går vidare", where the host advances manually). Each player has a "Klar" (done) button. The screen advances when all eligible reviewers are done or the timer expires. **Since BJ-375 (owner, 2026-12-10)** every report tap is saved on the server at once and counts when the category closes; "Klar" only signals done.
- **Search link (BJ-417):** each answer has a "🔎 Google" link for the category and the answer in the room's language; it always opens a new tab.
- **Host override (optional setting, default off):** the host may mark an answer valid or invalid, which overrides the reports. The override is shown in the results ("Värden godkände").

### 6.7 Scoring
| Outcome | Points |
|---|---|
| Valid and unique within the category | **10** |
| Valid and shared with ≥ 1 other player (duplicate per §6.5) | **5** |
| Invalid, empty, or wrong first letter | **0** |

- The round total is the sum over categories. The game total is the sum over rounds. Ties share a placement.
- **Optional host setting** "Ensam kvar" (sole survivor): if only one player has a valid answer in a category, it scores **15** instead of 10. Default off.

### 6.8 Game end
- A game has **1–20 rounds** (default 5).
- After the last round: a podium (top 3), a full leaderboard, round-by-round detail, and a **share card** image (§7.8).
- **"Spela igen"** (rematch) keeps the room, players and settings and starts a new game.

### 6.9 Room lifecycle states (server-authoritative)

```mermaid
stateDiagram-v2
  [*] --> LOBBY
  LOBBY --> LETTER_REVEAL: host starts (>= 2 players)
  LETTER_REVEAL --> ANSWERING
  ANSWERING --> COLLECTING: STOPP or timeout
  COLLECTING --> VALIDATING: deadline + grace passed
  VALIDATING --> VALIDATING: next category
  VALIDATING --> ROUND_RESULTS: last category reviewed
  ROUND_RESULTS --> LETTER_REVEAL: more rounds
  ROUND_RESULTS --> GAME_OVER: last round
  GAME_OVER --> LOBBY: rematch
  LOBBY --> CLOSED: empty or idle 30 min
  GAME_OVER --> CLOSED: idle 30 min
  CLOSED --> [*]
```

- Every transition is executed by the server (a Postgres function or an Edge Function) after validating preconditions. Any client may *request* an advance (`advance_room(room_id)`); the server checks `now() >= deadline` or the "all done" conditions. This removes the need for any always-on server process.
- Every transition increments a `state_version`. Clients ignore stale messages.

---

## 7. Functional requirements

**Priority:** MoSCoW. **Phase:** MVP = first Android release · v1.1 = shortly after · v2 = later.

### 7.1 Onboarding and identity (E01)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-001 | The first launch shows max 3 short intro cards (how to play), skippable. | Must | MVP |
| FR-002 | The player chooses a **nickname** (2–16 chars, profanity-filtered, unique within a room by suffixing "#2") and an **avatar** from an original set (≥ 24 options). | Must | MVP |
| FR-003 | **No sign-up needed:** an anonymous account is created silently (Supabase anonymous sign-in). | Must | MVP |
| FR-004 | Optional account linking (Google; Apple when iOS ships) to keep Pro and stats across devices. Pro restore also works through the store without an account. | Should | v1.1 |
| FR-005 | Age confirmation on first launch ("Jag är 13 år eller äldre"). If the player says no, free-text chat and public rooms are disabled for that profile. | Must | MVP |
| FR-006 | An analytics/crash-reporting consent dialog (accept / decline / read more), changeable later in Settings. | Must | MVP |

### 7.2 Home and navigation (E02)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-010 | The home screen has: **Skapa rum** (create room) · **Gå med** (join with code) · **Dagens utmaning** (daily challenge) · **Öva själv** (solo practice) · Profile/Settings. | Must | MVP |
| FR-011 | Deep links `https://<domain>/r/<CODE>` and `kubi://r/<CODE>` (the old `bokstavsjakt://r/<CODE>` keeps working) open the app straight into that room's join flow. If the app is not installed, the link opens a small web page with store links (GitHub Pages). | Must | MVP |
| FR-012 | "Senaste rum" (recent rooms) lists the last 5 rooms for quick rejoin while they are open. | Could | v1.1 |

### 7.3 Rooms and lobby (E03)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-020 | **Create room** with settings: max players (2–6 free; up to **50** with Pro; a room keeps a larger size it already has, BJ-467), rounds (1–20), time preset, STOPP rule, letter pool, categories, review timer, host override on/off, chat mode (§7.9), optional **password** (4–12 chars). | Must | MVP |
| FR-021 | A room gets a 6-character join code from an unambiguous alphabet (no 0/O/1/I/L). Codes are unique among open rooms. | Must | MVP |
| FR-022 | **Join** by code, link or QR code (the app shows the QR code in the lobby). Password-protected rooms ask for the password. | Must | MVP |
| FR-023 | The lobby shows players (avatar, nickname, host crown, Pro badge if any), settings summary, an invite/share button, and a "Starta" button (host only, ≥ 2 players). | Must | MVP |
| FR-024 | **Host controls:** change settings in the lobby, kick a player (with an optional 10-minute ban from that room), transfer host, close the room. | Must | MVP |
| FR-025 | **Host migration:** if the host disconnects for > 90 s (owner decision 2026-12-10, OQ-76), the longest-present player becomes host automatically. | Must | MVP |
| FR-026 | **Late join:** a player may join mid-game. They enter at the next LETTER_REVEAL with 0 points (or the current lowest score, if the host chooses that setting). | Should | MVP |
| FR-027 | **Reconnect:** a player who drops (network, app in background) can rejoin within 5 min and keeps their score and answers. | Must | MVP |
| FR-028 | A room with a Pro host can hold up to 50 players. Other players in the room need no Pro. | Must | MVP |
| FR-029 | **Public rooms / quick play** with strangers: a list of open public rooms and a "Snabbspel" button that joins one. Requires the moderation stack (§7.10) to be proven in production first. | Should | v2 |

### 7.4 Round play (E04)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-030 | A letter-reveal animation, then an answer screen with one input per category, a countdown bar, and a STOPP button that follows the room's STOPP rule (§6.3). | Must | MVP |
| FR-031 | Inputs auto-advance to the next category on "Nästa" (keyboard return). Each input shows inline when the answer does not start with the letter (soft warning, not blocking). | Must | MVP |
| FR-032 | Answers are saved locally on every change, so an app crash or restart within the round does not lose them. | Must | MVP |
| FR-033 | Answers are sent to the server **once**, when the round ends (STOPP or timeout), plus an early "send now" if the player presses STOPP. Not per keystroke. | Must | MVP |
| FR-034 | When someone presses STOPP, all players see who stopped ("Alex tryckte STOPP!") and the 3 s grace countdown. | Must | MVP |
| FR-035 | Players who did not submit (disconnected) score 0 for that round but stay in the game. | Must | MVP |

### 7.5 Validation phase (E05)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-040 | A review screen per category, as §6.6: grouped duplicates, a "✓ Känt ord" badge, a report toggle per answer, a "Klar" button, a review timer, and a counter of how many players are done. | Must | MVP |
| FR-041 | A player's reports are saved at each tap (BJ-375, replacing "one request on Klar"); they count when the category closes. | Must | MVP |
| FR-042 | After each category, the outcome shows briefly (valid / invalid with report count). | Should | MVP |
| FR-043 | Host override per answer when enabled (§6.6). | Could | v1.1 |

### 7.6 Results and scoring (E06)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-050 | The round results screen shows each player's round points, total points, rank change (▲▼), and per-category detail on tap. | Must | MVP |
| FR-051 | The game-over screen shows a podium, a full leaderboard, "Spela igen" (rematch) and "Lämna" (leave). | Must | MVP |
| FR-052 | Scoring follows §6.7 exactly and is computed **server-side**. Clients only display it. | Must | MVP |

### 7.7 Categories and packs (E07)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-060 | A built-in Swedish category library (≥ 120) grouped in themes, with search and a "Slumpa" (random set) button. | Must | MVP |
| FR-061 | Custom categories: free hosts ≤ 3 per room; Pro unlimited. Profanity-filtered. | Must | MVP |
| FR-062 | **Saved category sets** (Pro): save, name, edit and reuse sets; up to 50 sets per user. | Must | MVP |
| FR-063 | **Category packs** (paid content, §8): themed sets with dictionary support, e.g. *Melodifestivalen*, *Sport i Sverige*, *Svensk mat & fika*, *Landskap & kommuner*, *Film & TV*, *Jul & midsommar*. | Should | v1.1 |
| FR-064 | Seasonal event sets, free for a limited time (Melodifestivalen in Feb–Mar, Midsommar in June, Jul in December). | Could | v1.1 |

### 7.8 Solo modes and sharing (E08)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-070 | **Dagens utmaning** (daily challenge): the same letter and 8 categories for everyone in Sweden, one attempt per day (the day runs 00:00–23:59 Europe/Stockholm). | Must | MVP |
| FR-071 | Daily challenge scoring: an answer is valid if it is in the category dictionary. **Rarity points:** 10 if < 5 % of players gave that answer, 7 if 5–20 %, 4 if > 20 %. Results are revealed after submitting; rarity is recalculated as more people play, and final results are fixed at day end. | Must | MVP |
| FR-072 | Daily leaderboard: national top 100, your own rank, and a friends list (players you have shared a room with in the last 30 days, opt-in). | Should | MVP |
| FR-073 | Streak counter (consecutive days played) with a gentle reminder notification (opt-in, §7.11). | Should | MVP |
| FR-074 | **Öva själv** (solo practice): pick categories and time, play offline against the clock; scored by dictionary only. | Should | MVP |
| FR-075 | **Share card:** after a game or a daily challenge, generate an image or emoji text ("Bokstavsjakt 1 dec · Ö · 62 p 🟩🟩🟨⬜…") without revealing answers, shareable through the system share sheet. | Must | MVP |
| FR-076 | **Bots** (computer opponents) for solo play using dictionary answers, with difficulty levels. | Could | v2 |
| FR-077 | **Pass-and-play** on one device (built, BJ-219; on Home since BJ-418): 2 players free, 3–8 with Pro (BJ-468). | Could | MVP |

### 7.9 Social: chat and reactions (E09)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-080 | **Chat modes** (host setting): *Av* (off) · *Snabbfraser* (quick phrases only, default) · *Fritext* (free text; only if every player in the room has confirmed age ≥ 13). | Must | MVP |
| FR-081 | Quick phrases (≥ 20, Swedish, e.g. "Snyggt!", "Det där räknas inte 😅", "En runda till?") and emoji reactions on the results screen. | Must | MVP |
| FR-082 | Free-text chat: max 120 chars per message, profanity filter, rate limit of 1 message / 2 s, available in lobby and between rounds (not during answering). | Must | MVP |
| FR-083 | Chat messages are **ephemeral**: broadcast only, never stored, except a snapshot attached to a moderation report (§7.10). | Must | MVP |
| FR-084 | A friends list with invite notifications. | Could | v2 |

### 7.10 Moderation and safety (E10)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-090 | A **Swedish and English profanity filter** applied to nicknames, custom categories, chat and answers. Blocked terms in answers are masked (`****`) for other players and auto-invalid. The list is maintained as data in the repo. | Must | MVP |
| FR-091 | **Report player** (nickname, chat, behaviour) with a reason. The report stores the reported content snapshot, room ID, time, and reporter/target IDs. | Must | MVP |
| FR-092 | **Block / mute:** a muted player's chat is hidden for you. A blocked player cannot join rooms you host, and you do not see their chat. | Must | MVP |
| FR-093 | **Auto-actions:** a user with ≥ 3 distinct-reporter reports in 24 h is chat-muted globally for 24 h, pending review. | Should | MVP |
| FR-094 | An **admin review** path: a minimal protected admin screen or SQL views plus a documented runbook for the Director to review reports and ban users (`banned_until`). | Must | MVP |
| FR-095 | Contact and support e-mail published in the app and the store listing. | Must | MVP |

### 7.11 Notifications (E11)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-100 | Opt-in push notifications: a daily challenge reminder (once per day, at a user-chosen time, default 18:00) and "your streak ends tonight". Nothing else in MVP. | Should | MVP |
| FR-101 | A room invite push from a friend. | Could | v2 |

### 7.12 Settings, privacy and account (E12)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-110 | Settings: nickname/avatar, language (Svenska / English), sound, music, haptics, notifications, analytics consent, chat default, blocked users list. | Must | MVP |
| FR-111 | **Delete my data:** removes the profile, stats, saved sets and reports authored, and revokes the anonymous account, within 30 days (immediately where technically possible). Reachable in ≤ 2 taps from Settings. | Must | MVP |
| FR-112 | **Export my data** as JSON via the share sheet. | Should | MVP |
| FR-113 | "Om appen": version, privacy policy, terms, licences/attributions (LEG-5), contact. | Must | MVP |

### 7.13 Purchases (E13)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-120 | A store screen with **Pro** (one-time) and category packs, and from phase 2 the **Kubi Club** subscription (monthly / yearly, ADR 0009) with its renewal price, period and how to cancel shown before purchase; prices loaded from the store (localised, VAT included). | Must | MVP |
| FR-121 | The **Pro** entitlement unlocks: rooms up to 50 players (free 6), unlimited custom categories (free 1), pass-and-play with 3–8 players (free 2), saved sets, extended stats, all seasonal sets permanently, and a Pro badge (opt-out). | Must | MVP |
| FR-122 | "Återställ köp" (restore purchases). | Must | MVP |
| FR-123 | Entitlements are verified **server-side** (store receipt → webhook → `entitlements` table). The server enforces Pro-only room sizes and limits. The client UI only reflects them. | Must | MVP |
| FR-124 | No purchase prompts during a round, during validation, or on the podium. Upsell appears only in the store screen, as a gentle note when a free limit is hit ("Rummet är fullt (6). Med Pro: upp till 50."), and as the Pro benefits flash cards (swiped, one "I want Pro" button, BJ-474) on Home when a 13+ player without Pro opens the app (BJ-470: never from a link or notification, never before onboarding, "Inte nu" always one tap away). | Must | MVP |

### 7.14 Statistics and profile (E14)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-130 | Profile stats: games played, wins, average points per round, best round, most-used letter, daily-challenge streak. | Should | MVP |
| FR-131 | Pro extended stats: per-category success rate, rarest valid answers, head-to-head against frequent friends. | Could | v1.1 |

### 7.15 Platforms (E15)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-140 | Android (Google Play, Sweden first; EU availability allowed). | Must | MVP |
| FR-141 | iOS (App Store), the same codebase. | Should | v1.1 (Director decision) |
| FR-142 | Web version (Expo web) so guests can join a room from a browser link without installing. | Should | v2 |

### 7.16 School mode (E16), v2
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-150 | A teacher creates a class room (up to 35) with a large "projector view". Pupils join by code with no account, nickname only. | Should | v2 |
| FR-151 | Chat is forced off. School-safe category packs (geografi, NO, SO, engelska ord). The teacher can remove nicknames. | Should | v2 |
| FR-152 | School licence purchase (per school per year) via an invoice or web checkout. | Could | v2 |

### 7.17 Localisation and new markets (E17)
| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-160 | All UI strings are in i18n files (sv default, en second). No hard-coded strings; a CI check enforces this. | Must | MVP |
| FR-161 | Alphabets, letter pools, normalisation folding rules, dictionaries and category libraries are **per-language data**. | Must | MVP |
| FR-162 | Romanian (ț/ș/ă/â/î handling, a Romanian library) as the second market (built, BJ-351 to BJ-361). | Could | MVP |

---

## 8. Monetisation

### 8.1 Principles
1. **No ads. Ever.** No ad SDK ships.
2. **No pay-to-win, no paid currency, no loot boxes.**
3. **The core game is complete for free:** friends can play full games together without paying.
4. **Pay for scale and personalisation:** big rooms, unlimited custom categories, extra content.
5. **No upsell during play** (FR-124).

### 8.2 Free vs Pro
| Feature | Free | Pro |
|---|---|---|
| Create and join rooms | ✅ (max 6 players) | ✅ up to **50 players** |
| Join rooms hosted by Pro users | ✅ (up to 50) | ✅ |
| Built-in category library | ✅ | ✅ |
| Custom categories per room | 1 | Unlimited |
| Saved category sets | – | ✅ (50) |
| Daily challenge and streak | ✅ | ✅ |
| Solo practice | ✅ | ✅ |
| Seasonal sets | During the season | Permanently |
| Extended statistics | – | ✅ |
| Pass-and-play on one phone | 2 players | 3–8 players |
| Pro badge | – | ✅ (optional) |

Free limits were lowered on 2026-12-13 (owner decision, BJ-467): 6 players (was 10) and 1 custom category (was 3), "just a taste". Rooms that already exist keep their size and unchanged categories. Pass-and-play is 2 players free, 3–8 with Pro (BJ-468).

**Kubi Club (built, ADR 0009; extended statistics come with Pro or Club).** An optional subscription for returning daily players, separate from Pro (neither unlocks the other): a monthly themed category pack, daily-challenge leagues per season (Bronze → Diamond), private friend and office leagues, two streak shields a month, extended statistics and a yearly "Wrapped". Club never changes scoring or validation and never raises room limits; free players keep the full game, the daily challenge and its leaderboard.

### 8.3 Price list (suggested, Director to confirm)
| Product | Type | Price (SEK, incl. VAT) |
|---|---|---|
| **Bokstavsjakt Pro** | Non-consumable | **49 kr** |
| Category pack (each) | Non-consumable | **19 kr** |
| **Alla paket** (all current and future packs) | Non-consumable | **79 kr** |
| **Kubi Club**, monthly | Auto-renewing subscription | **29 kr / month** |
| **Kubi Club**, yearly | Auto-renewing subscription | **199 kr / year** |
| School licence (v2) | Yearly, web/invoice | ~495 kr per school (to validate) |

Optional later experiment: a "Pro + Alla paket" bundle at 99 kr.

### 8.4 Revenue stack and fees
- Google Play: 15 % fee on the first USD 1M/year (Google's lower service-fee tier for small developers; the Director must enrol).
- **RevenueCat** (free below its monthly revenue threshold) **or** a direct Play Billing integration. Decide by ADR. Preference: RevenueCat for simpler cross-platform entitlements and a webhook.
- Receipts are verified server-side through the webhook (FR-123).

### 8.5 Monetisation metrics
Pro conversion %, average revenue per paying user, pack attach rate, "free limit hit → Pro purchase within 24 h" conversion, refund rate.

---

## 9. UX and design requirements

### 9.1 Design principles
- **60-second promise:** from install to playing in a friend's room in ≤ 60 s (no sign-up, nickname + avatar only).
- **Thumb-first:** all primary actions in the lower half of the screen. Big tap targets (≥ 48 dp).
- **Readable chaos:** big rooms (50 players) must stay readable: compact lists, grouped duplicate answers, progress counters.
- **Swedish warmth:** friendly, slightly playful Swedish copy (*"Snyggt!", "Ojdå, det räknas inte"*), never mocking.
- **Celebrate, don't nag:** satisfying letter reveal, STOPP moment and podium. Zero upsell on those screens.

### 9.2 Visual identity (original)
- An **original** palette, typography, iconography and avatar set. It must not resemble StopotS (avoid its purple-hexagon look).
- **Chosen direction (Director, 2026-12-01): "Folkkonst".** Swedish folk art, modernised: unmistakably Swedish, strong in the store, natural for Midsommar and Christmas events. Reference moodboard: https://claude.ai/artifact/TJjhs1dM7qkBkRhpq9MTUV (artboard "C · Folkkonst").
- **Design tokens (light theme):**

  | Token | Name | Hex | Use |
  |---|---|---|---|
  | `color.primary` | Dalaröd | `#B3261E` | STOPP button, letter tile, active field border. White text on it (≈6.6:1). |
  | `color.secondary` | Allmogeblå | `#234E8C` | Headers, top bars, links. White text on it. |
  | `color.accent` | Vete | `#F2C14E` | Secondary buttons (dark text), timer fill, dividers |
  | `color.success` | Löv | `#3F7D3A` | "Känt ord", valid states, decorative leaves. Text tint `#2F6029` on `#E1EEDC`. |
  | `color.background` | Linne | `#F7F1E6` | App background |
  | `color.text` | Tjära | `#2A1E17` | Body text, outlines, button shadows |
  | `color.textMuted` | – | `#6A584C` | Labels, captions (≥ 4.5:1 on Linne) |
  | `color.danger.bg` / `color.danger.text` | – | `#F6DCD9` / `#8E1D17` | "Rapportera", invalid answers |

  A dark theme must be derived from the same family (e.g. a deep folk-blue background, wheat and red accents) and pass NFR-ACC-2. Design it as a story before implementing.
- **Fonts:** *Rubik* 700–800 for headings, the letter reveal and buttons; *Nunito Sans* 400–800 for UI text. Both are SIL OFL Google Fonts with full Swedish glyph coverage, bundled in the app, not fetched at runtime.
- **Component style:** a "hand-printed" look: 2–3 px dark (Tjära) outlines, a hard offset shadow (`4px 4px 0` Tjära) on primary and secondary buttons, 8–10 px corner radius, the round letter tile in Dalaröd with a wheat ring, and a wheat stripe under the top bar.
- **Ornaments:** simple, **original** painted-flower and leaf motifs (vector, a handful of reusable shapes) used sparingly: onboarding, empty states, the podium and seasonal events. Never behind text and never on the answering screen. Do not copy existing kurbits paintings or the traditional Dala horse shapes of specific makers; draw our own simplified motifs.
- **Seasonal skins** reuse the same tokens with extra ornaments: Midsommar (flower wreath), Jul (red-and-wheat straw-star motif), Melodifestivalen (no folk ornaments; keep it neutral).
- **Avatars:** an original illustrated set, or a CC0-licensed generator style. Licence recorded in `docs/LICENSES.md`.
- **Sounds:** CC0 sound effects (e.g. Kenney.nl CC0 packs) plus an original short jingle (optional). Sound is off-able.
- Dark mode and light mode.

### 9.3 Key screens (each needs a wireframe in `docs/design/` before its story starts)
1. Intro / onboarding
2. Home
3. Create room (settings)
4. Category picker (library, custom, saved sets)
5. Join (code / QR / password)
6. Lobby
7. Letter reveal
8. Answering
9. STOPP / grace overlay
10. Validation (per category)
11. Round results
12. Game over / podium / share
13. Daily challenge (play, results, leaderboard)
14. Solo practice
15. Store (Pro, packs)
16. Profile and stats
17. Settings, privacy, licences
18. Report / block dialogs
19. Error and empty states: offline, room full, room closed, wrong password, kicked, banned, version too old

### 9.4 Copy and tone
- All copy is in Swedish (sv-SE) first; English second.
- Copy lives in i18n files. A copy review (Director) happens before release.
- Use "du" form; short sentences; no anglicisms where a Swedish word exists ("Rum", not "Lobby" in visible UI, where it reads naturally).

---

## 10. Content: dictionaries and the category library

### 10.1 Dictionaries (for the "✓ Känt ord" badge, the daily challenge and solo practice)
| Category type | Source (verify licence before use) | Notes |
|---|---|---|
| Städer/orter (cities, places) | Wikidata (CC0); Lantmäteriet open place names (verify licence) | Swedish places, plus world cities with Swedish names (Köpenhamn, München) |
| Länder (countries) | Wikidata (CC0), CLDR Swedish country names (Unicode licence) | |
| Djur, växter (animals, plants) | Wikidata (CC0) Swedish labels; Dyntaxa vernacular names (verify licence) | Common Swedish names only |
| Förnamn (first names) | SCB (Statistics Sweden) name statistics, open data (verify licence) | Names with ≥ 10 bearers |
| Yrken (professions) | SSYK occupation titles (SCB) (verify licence) | |
| General words / objects | Folkets lexikon (CC BY-SA, so share-alike and attribution apply to the derived list) or other open Swedish word lists | Record the share-alike obligations |
| Artister, filmer, lag (artists, films, teams) | Wikidata (CC0) | Popular items only (by sitelinks or other popularity signals) |

Requirements:
- **CNT-1:** dictionaries are built by a reproducible **content pipeline** (Python or Node script in `pipeline/`, run in GitHub Actions on demand), producing versioned, compressed JSON bundles per language and category type.
- **CNT-2:** bundles ship **inside the app** (no runtime download in MVP) and are also loaded into Postgres for server-side daily-challenge scoring.
- **CNT-3:** every bundle records source, licence, retrieval date and item count. `docs/LICENSES.md` is generated from this metadata.
- **CNT-4:** a size budget of ≤ 6 MB total compressed dictionaries in the app bundle (NFR-PERF-5).
- **CNT-5:** a profanity and sensitive-term filter is applied to dictionary content before shipping.

### 10.2 Built-in category library (≥ 120 at MVP)
| Theme | Examples |
|---|---|
| Klassiker | Stad, Land, Flod/sjö, Djur, Växt, Förnamn, Yrke, Sak |
| Sverige | Svensk stad, Landskap, Kommun, Svensk kändis, Svensk maträtt, Fikabröd, Svensk artist |
| Mat & dryck | Frukt, Grönsak, Maträtt, Dryck, Godis, Kryddor |
| Kultur | Film, TV-serie, Låt, Bok, Artist/band, Seriefigur |
| Sport | Sport, Idrottare, Lag, Allsvenskt lag, SHL-lag |
| Vardag | Klädesplagg, Märke, Sak i köket, Sak i badrummet, Saker man tar med till stranden |
| Natur | Fågel, Fisk, Insekt, Träd, Blomma, Svamp |
| Kul & kluriga | Ursäkter för att komma sent, Saker man säger till en katt, Något som är gult, Ord som rimmar på "ö"-ljud |
| Skola (v2) | Grundämne, Huvudstad, Engelskt verb, Historisk person |

---

## 11. Non-functional requirements (NFR)

### 11.1 Performance
| ID | Requirement |
|---|---|
| NFR-PERF-1 | State transitions (STOPP → all clients see grace overlay) reach clients in Sweden within **≤ 500 ms p95** on 4G. |
| NFR-PERF-2 | Cold start to an interactive home screen in ≤ 3 s on a mid-range Android device (e.g. 2022 Samsung A-series). |
| NFR-PERF-3 | 60 fps during answering and review on mid-range devices. No jank when 50 players are listed. Use virtualised lists. |
| NFR-PERF-4 | A room of 50 players completes a full round (answers, 8 review screens, results) without any client receiving > 300 realtime messages. |
| NFR-PERF-5 | App download size ≤ 40 MB (Android App Bundle per-device download). Dictionaries ≤ 6 MB compressed. |

### 11.2 Scalability within free tiers
| ID | Requirement |
|---|---|
| NFR-SCALE-1 | **Message budget design:** no per-keystroke or per-second messages. Timers are computed client-side from server timestamps. Answers go in one request per player per round; reports in one request per player per category; results are broadcast once per transition. |
| NFR-SCALE-2 | The design stays within the Supabase free plan (verify current limits at build time; at the time of writing roughly 200 concurrent realtime connections, ~2M realtime messages per month, 500 MB database, 50k monthly active auth users). Document the computed capacity in `docs/CAPACITY.md`, e.g. "≈ N games per month". |
| NFR-SCALE-3 | A usage dashboard (SQL view, with a scheduled job writing a daily usage row) plus an alert (e-mail via a GitHub Actions check) at 70 % of any free-tier limit. |
| NFR-SCALE-4 | Rooms, rounds and answers are deleted 24 h after a game ends. Only aggregated stats are kept (NFR-PRIV-3). This keeps the database small. |

### 11.3 Reliability and resilience
| ID | Requirement |
|---|---|
| NFR-REL-1 | No lost answers: local persistence (FR-032), plus a submission retried with an idempotency key until acknowledged or the round is closed. |
| NFR-REL-2 | Automatic reconnect with exponential backoff. The room state is re-fetched in full on reconnect (snapshot plus `state_version`). |
| NFR-REL-3 | The server tolerates duplicate or out-of-order requests: all mutations are idempotent and version-checked. |
| NFR-REL-4 | A room never gets stuck: any client can call `advance_room`, and a scheduled cleanup job (pg_cron, every minute) advances or closes rooms whose deadlines have passed with no connected clients. |
| NFR-REL-5 | Crash-free sessions ≥ 99.5 % (measured with consented crash reporting). |
| NFR-REL-6 | A **minimum supported version** check: the server can tell old clients to update (a soft prompt, then a hard block for breaking protocol changes). |
| NFR-REL-7 | **Free-plan pause risk:** Supabase free projects pause after a period of inactivity. Prevent this with the scheduled jobs (daily challenge creation) and document the restore runbook. |

### 11.4 Security
| ID | Requirement |
|---|---|
| NFR-SEC-1 | **Row Level Security on every table, deny by default.** Clients read only what they are allowed to (their rooms, their profile). All writes go through server functions that validate membership, state and limits. |
| NFR-SEC-2 | **Server-authoritative game:** the letter draw, deadlines, answer acceptance, validation outcome, scoring, room limits and Pro enforcement all happen on the server. A modified client cannot score points it did not earn. |
| NFR-SEC-3 | Answers of other players are **not readable** before the round's COLLECTING state ends (RLS plus function checks), so nobody can peek and copy. |
| NFR-SEC-4 | Room passwords are stored hashed (bcrypt/argon2 via pgcrypto). Join attempts are rate-limited (5 failures per 10 min per user per room). |
| NFR-SEC-5 | Rate limits on room creation (10/hour/user), chat (FR-082), reports (20/day/user) and joins. |
| NFR-SEC-6 | Secrets (service role key, webhook secret, store keys) live only in GitHub Actions secrets and Supabase function secrets. **Never in the repo, the client, logs or chat.** A secret-scanning check runs in CI. |
| NFR-SEC-7 | The purchase webhook verifies its shared secret. Entitlement changes are logged. |
| NFR-SEC-8 | A dependency audit runs in CI (`npm audit` plus a gate script; any accepted risk needs a written reason in `audit-accepted.json`). |
| NFR-SEC-9 | Input validation with schemas (e.g. zod) on every client→server payload and every realtime message. Unknown fields are rejected. |

### 11.5 Privacy (GDPR)
| ID | Requirement |
|---|---|
| NFR-PRIV-1 | Collect only: anonymous user ID, nickname, avatar, age-confirmation flag, settings, game stats, purchases/entitlements, moderation records, optional push token. **No** e-mail, phone, contacts, location or advertising ID in MVP. |
| NFR-PRIV-2 | Analytics and crash reporting only after consent (FR-006). IP addresses not stored by our code. Analytics configured to the EU region with person profiles disabled where possible. |
| NFR-PRIV-3 | **Retention:** game content 24 h after game end; chat never stored (FR-083); moderation snapshots 90 days; daily-challenge answers aggregated (counts) after day end, individual rows deleted after 7 days; deleted accounts purged within 30 days. |
| NFR-PRIV-4 | The privacy policy (sv/en) is hosted on GitHub Pages and linked from the store listing and the app. |
| NFR-PRIV-5 | Data export and deletion (FR-111/112) are covered by integration tests. |

### 11.6 Accessibility
| ID | Requirement |
|---|---|
| NFR-ACC-1 | Every interactive element has a screen-reader label (TalkBack/VoiceOver) in Swedish. Tested with automated a11y checks in component tests. |
| NFR-ACC-2 | Text contrast ≥ 4.5:1 (≥ 3:1 for large text). Never rely on colour alone (valid/invalid also shows an icon and text). |
| NFR-ACC-3 | Supports system font scaling up to 200 % without clipping critical UI. |
| NFR-ACC-4 | A reduced-motion setting is respected (no letter-reveal spin, shorter animations). |
| NFR-ACC-5 | Timers: an accessibility option for longer review timers is available to the host (the existing presets satisfy this). |

### 11.7 Compatibility
| ID | Requirement |
|---|---|
| NFR-COMP-1 | Android: the minimum API level supported by the chosen Expo SDK. Target API level as required by Google Play at release time. |
| NFR-COMP-2 | Phones 5"–7" portrait. Tablets supported in portrait (landscape: v2). |
| NFR-COMP-3 | Swedish keyboard input including å/ä/ö, auto-correct allowed, and no lost characters with IME composition. |

### 11.8 Maintainability and code quality
| ID | Requirement |
|---|---|
| NFR-MAINT-1 | TypeScript `strict` everywhere. ESLint with **zero warnings**. Prettier formatting. |
| NFR-MAINT-2 | **Test coverage 100 %** (statements, branches, functions, lines) for `game-core`, server functions and SQL logic. ≥ 95 % for app code overall, enforced in CI. Exclusions only for generated code and thin platform glue, each with an inline justification comment. |
| NFR-MAINT-3 | Clear module boundaries: `packages/game-core` (pure rules, no I/O) · `app/` (Expo UI) · `supabase/` (migrations, functions, tests) · `pipeline/` (content) · `docs/`. |
| NFR-MAINT-4 | Architectural decisions recorded as ADRs in `docs/adr/NNNN-title.md`. |
| NFR-MAINT-5 | No new dependency without a recorded reason (licence, size, maintenance status) in the commit body or an ADR. Prefer the Expo SDK's built-in modules. |
| NFR-MAINT-6 | An unused-exports and dead-code check in CI. |

### 11.9 Observability
| ID | Requirement |
|---|---|
| NFR-OBS-1 | Consented product analytics (e.g. PostHog free tier, EU host) with a documented event list: `app_open`, `room_created`, `room_joined` (source: code/link/QR), `game_started`, `round_completed`, `game_completed`, `daily_started/completed`, `store_viewed`, `purchase_completed`, `limit_hit`, `report_sent`. No answer text, no nicknames. |
| NFR-OBS-2 | Crash reporting (e.g. Sentry free tier) with PII scrubbing; consented. |
| NFR-OBS-3 | Server logs for function errors; a weekly health summary job (open rooms, error counts, usage vs limits). |

### 11.10 Cost
| ID | Requirement |
|---|---|
| NFR-COST-1 | Monthly infrastructure cost **$0** at MVP scale. Every service used must have a free tier sufficient for the projected scale, documented in `docs/COSTS.md`. |
| NFR-COST-2 | Any change that could create a bill (a new service, a paid tier, a usage spike) must be flagged to the Director **before** merging. |
| NFR-COST-3 | No runtime AI/LLM calls. No paid APIs. |

---

## 12. Architecture and technical design choices

### 12.1 Stack (decided)
| Layer | Choice | Why |
|---|---|---|
| App | **Expo (React Native) + TypeScript**, Expo Router | One codebase for Android, iOS and web. Free tooling. Proven by the Director's existing app. |
| Client state | Lightweight store (e.g. Zustand) for game state, plus React hooks | Small, testable. ADR required if choosing otherwise. |
| Animations | `react-native-reanimated` (bundled with Expo) | Smooth letter reveal and transitions |
| Backend | **Supabase**: Postgres, Auth (anonymous sign-in), Realtime (Broadcast + Presence), Edge Functions (Deno), pg_cron | Free tier, no servers to run, RLS security model |
| Server logic | **Postgres functions (RPC)** for state transitions and scoring; Edge Functions only for webhooks and tasks that need HTTP | Transactions and RLS in one place. Fewer moving parts. |
| Realtime | One Broadcast channel per room (`room:<id>`) for state-change events; Presence for the lobby and connection status | Matches the message-budget design (NFR-SCALE-1) |
| Payments | RevenueCat (free tier) with a webhook to an Edge Function, or direct Play Billing (ADR) | Server-side entitlement truth |
| Push | Expo push notifications (free) | Daily reminder only |
| Analytics / crashes | PostHog free tier (EU) / Sentry free tier, consent-gated | $0 at MVP scale |
| Web pages | GitHub Pages: privacy policy, terms, join-link fallback, Android App Links `assetlinks.json` | $0 |
| CI/CD | GitHub Actions; Android release builds in CI (Gradle), or the EAS free tier | $0 within free minutes |
| Content pipeline | Script in `pipeline/` run by a GitHub Actions workflow | Reproducible, licensed content |

### 12.2 Data model (initial; refine in migrations)
| Table | Purpose (key columns) |
|---|---|
| `profiles` | `id` (auth uid), `nickname`, `avatar`, `age_confirmed`, `settings` jsonb, `created_at`, `banned_until`, `chat_muted_until` |
| `rooms` | `id`, `code`, `host_id`, `state`, `state_version`, `settings` jsonb, `password_hash`, `max_players`, `current_round`, `deadline_at`, `created_at`, `closed_at` |
| `room_players` | `room_id`, `user_id`, `joined_at`, `left_at`, `is_connected`, `score_total`, `kicked_until` |
| `rounds` | `id`, `room_id`, `number`, `letter`, `categories` jsonb, `started_at`, `stopped_by`, `deadline_at`, `state` |
| `answers` | `round_id`, `user_id`, `category_index`, `text`, `normalized`, `auto_invalid_reason`, `is_valid`, `points` |
| `answer_reports` | `round_id`, `category_index`, `answer_user_id`, `reporter_id` (unique together) |
| `category_sets` | `id`, `owner_id`, `name`, `categories` jsonb (Pro) |
| `daily_challenges` | `date`, `letter`, `categories` jsonb |
| `daily_answers` / `daily_stats` | per-user submissions (7-day retention) / aggregated counts per normalised answer |
| `entitlements` | `user_id`, `product_id`, `active`, `source`, `updated_at` |
| `moderation_reports` | `id`, `reporter_id`, `target_id`, `room_id`, `reason`, `snapshot`, `created_at`, `status` |
| `blocks` | `user_id`, `blocked_user_id` |
| `usage_daily` | daily usage counters for the free-tier dashboard |
| `app_config` | minimum supported version, feature flags |

### 12.3 Realtime protocol
- Every Broadcast event is `{ type, roomId, stateVersion, payload }`, validated by a shared schema.
- **Events:** `state_changed` (new state plus a snapshot delta), `player_joined/left`, `stop_pressed`, `review_progress` (count only), `chat` (if enabled), `reaction`.
- Clients that detect a `stateVersion` gap re-fetch the snapshot via RPC `get_room_snapshot`.
- Contract tests pin each event's schema. Protocol changes bump `protocol_version` and the minimum app version (NFR-REL-6).

### 12.4 Shared game logic
- `packages/game-core` holds pure functions: `normalize`, `isSameAnswer`, `startsWithLetter`, `drawLetter`, `scoreCategory`, `decideValidity`, `nextState` (the state-machine guard).
- The server-side implementation (SQL/plpgsql or an Edge Function) must pass the **same JSON test vectors** (`packages/game-core/test-vectors/*.json`), run in both the TypeScript and the SQL test suites. This prevents client/server drift.

### 12.5 Environments
- `local`: Supabase CLI local stack (Docker) or a local Postgres for SQL tests.
- `prod`: one Supabase free project. A second free project for `staging` only if the free-plan project limit allows it (the Director's other app may already use one). Otherwise, use preview data in prod behind a feature flag. Decide by ADR.

---

## 13. Testing strategy

| Level | Tooling (free) | Scope | Gate |
|---|---|---|---|
| Unit | Jest + ts-jest | `game-core` (100 %), hooks, utilities | CI, coverage threshold |
| Component | React Native Testing Library + jest-native, a11y queries | Every screen state, including error/empty states | CI |
| SQL / server | pgTAP or Jest against a real Postgres (local/CI service container) | RLS policies (allowed and denied), every RPC, state transitions, scoring parity via test vectors, retention jobs | CI |
| Edge Functions | Deno test | Webhook signature, entitlement updates | CI |
| Contract | Shared schema tests | Realtime event and RPC payload schemas | CI |
| End-to-end | **Maestro** (open-source) on an Android emulator in GitHub Actions | Critical flows: create → join via link → play a round → validate → results; purchase (test track); delete data | Nightly and before release |
| Load / simulation | Node script simulating 50 headless clients against local Supabase | NFR-PERF-1/4 and the message budget | Before release |
| Manual | Director device test checklist (`docs/QA-CHECKLIST.md`) | Real devices, store purchase, push | Each release |

**Critical test lists that must exist** (minimum):
- **Normalisation:** å/ä/ö never folded; é→e; articles; whitespace; the duplicate-merge boundary cases (§6.5).
- **First-letter rule** for every letter in the pool, including Å/Ä/Ö versus A/O.
- **Validation thresholds:** 2, 3, 4 and 50 players; ties; self-report blocked; host override.
- **Scoring:** unique, shared, invalid, empty, the optional 15-point rule.
- **Late submissions:** rejected after deadline plus grace; idempotent resubmission.
- **Free versus Pro limits** enforced server-side (a forged client request for 50 players without Pro is rejected).
- **RLS:** a non-member cannot read a room; answers are hidden before COLLECTING ends.
- **Moderation:** filter on all four inputs; block prevents joining; auto-mute threshold.
- **Data deletion** removes everything listed in FR-111.

---

## 14. Development process and rules (binding)

1. **TDD is mandatory: Red → Green → Refactor.** Write a failing test that expresses the acceptance criterion first, make it pass with the simplest code, then refactor with tests green. No production code without a test that would fail if the behaviour regressed.
2. **Trunk-based development directly on `main`.** No feature branches, no pull requests (solo developer plus Claude). **One backlog story per push**, never batched.
3. **Commit format:** the subject starts with the story key, e.g. `BJ-104: server-side duplicate detection for answers`. The body explains *why* when not obvious and records any new dependency's reason.
4. **Quality gate before every push:** run `npm run verify` locally (lint with zero warnings, typecheck, all tests with coverage thresholds, SQL tests, schema and contract tests, i18n hard-coded-string check, unused-exports check). CI (GitHub Actions) runs the same on every push to `main`, plus the dependency audit gate and an Android build. **A red CI on `main` is fixed before any new story starts.**
5. **The backlog is updated in the same push** that completes a story: status `TODO → DONE` (or `BLOCKED` with a reason). New work discovered is appended as new stories with the next free key, never renumbering existing ones.
6. **Definition of Ready** (before starting a story): dependencies are DONE; acceptance criteria are testable; a wireframe exists for UI stories; any licence or cost question is answered.
7. **Definition of Done:** every acceptance criterion is true and tested; coverage thresholds hold; docs updated (PRD/ADR/LICENSES/COSTS as relevant); no new warnings; no secrets; the cost invariant holds; the backlog is updated; the working tree is clean after the push.
8. **Documentation:** non-obvious decisions are recorded (commit body for local choices, an ADR for architectural ones). Code comments state constraints the code can't show, not narration.
9. **Secrets policy:** never commit, print or paste secrets. Use GitHub secrets and Supabase function secrets. Only public keys (e.g. the Supabase publishable key) may appear in client config.
10. **Dependency policy:** prefer Expo SDK modules and the standard library. Every new dependency needs a reason (licence compatible with commercial use, maintained, size impact).
11. **Feature flags** (in `app_config`) for risky features (public rooms, free-text chat) so they can be switched off without a release.
12. **Release process:** internal testing track → closed testing (≥ 12 testers for 14 days, as Google Play currently requires for new personal developer accounts, if applicable) → production staged rollout (20 % → 100 %). Semantic versioning; a store changelog in Swedish.
13. **Invariants** that every story must respect (check them in the DoD):
    1. No ads, no ad SDK.
    2. No upsell during play, validation or the podium.
    3. The server is authoritative for scoring, limits and entitlements.
    4. Privacy: consent first; deletion is reachable from Settings at all times.
    5. Original IP only (§1.1).
    6. Cost ≈ $0 (§16).

---

## 15. Release plan (phases)

| Phase | Scope | Exit criteria |
|---|---|---|
| **0: Foundations** | Repo, CI, Expo app shell, Supabase project, migrations framework, `game-core` with test vectors, i18n, design tokens, privacy/terms pages, licence tracking | CI green, `verify` passes, empty app runs on device |
| **1: MVP (Android, SE)** | E01–E15 items marked MVP: rooms up to 10/50 (free 6 since BJ-467), custom categories, password, validation, scoring, results, rematch, chat modes, moderation, daily challenge, solo practice, share card, Pro and restore, settings, delete/export, analytics consent | All MVP FRs DONE, NFRs verified (load test, a11y, security checklist), closed test passed, store listing ready |
| **1.1** | Category packs, seasonal events, account linking, extended stats, host override, iOS (if approved) | Pack purchase flow tested; iOS review passed |
| **2** | School mode, iOS. (Public rooms and quick play, web, bots, pass-and-play, friends and invites, Romanian and Club were built before launch, §1.2; public rooms stay behind their flag until the owner turns them on.) | Owner decision |

---

## 16. Cost plan (target $0/month)

| Item | Service / tier | Expected cost | Upgrade trigger |
|---|---|---|---|
| Backend | Supabase free plan | $0 | > 70 % of any limit for 7 days, then Pro ($25/month), only when revenue covers it |
| Push | Expo push | $0 | – |
| Analytics | PostHog free tier | $0 | Free event quota approached: sample events |
| Crash reporting | Sentry free tier | $0 | Quota approached: lower the sample rate |
| CI | GitHub Actions (free minutes; unlimited for public repos) | $0 | Private repo minutes approached: slim the jobs, or make the repo public (Director decision) |
| Builds | Gradle in CI / EAS free tier | $0 | – |
| Web pages | GitHub Pages | $0 | – |
| Payments | RevenueCat free tier + store fee (15 %) | $0 fixed | RevenueCat revenue threshold reached (revenue covers it by then) |
| Google Play developer account | Already owned by the Director | $0 | – |
| Apple Developer Program | Only if iOS ships | ~$99/year | Director decision (§19) |
| Domain (optional) | – | ~100–150 kr/year, optional | Use the GitHub Pages domain until a custom domain is worth it |
| Fonts, sounds, avatars, dictionaries | Open licences (OFL, CC0, CC BY-SA with attribution) | $0 | – |

---

## 17. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A competitor (Onmobio) adds Swedish support | Medium | Win on local depth (packs, culture, å/ä/ö quality), no ads, social quality. Ship fast. |
| Toxic chat or answers from strangers | High (store removal, reputation) | MVP has friend rooms only; quick-phrase chat by default; filter, report, block and auto-mute; public rooms only in phase 2 behind a flag |
| Free-tier limits exceeded by a viral spike | Medium | Message-budget design, capacity doc, usage alerts at 70 %, Pro revenue covers the $25 upgrade |
| Realtime desync in big rooms | High (bad reviews) | Server-authoritative state, versioned events, snapshot recovery, 50-client load simulation before release |
| Dictionary licences (share-alike) | Medium | Licence metadata per bundle, attribution screen, prefer CC0 sources |
| The name is already a trademark | Medium | Register searches before store submission (LEG-7) |
| Low willingness to pay | Medium | Fair 49 kr one-time price, clear Pro value (50-player rooms), packs as upsell, school licence later |
| Google closed-testing requirement delays launch | Low | Recruit 12+ testers early (friends, family) |
| Free-plan project pause | Low | Daily scheduled jobs keep the project active; restore runbook |

---

## 18. Acceptance examples (Gherkin style, to seed story criteria)

```gherkin
Feature: Report-based validation
  Scenario: Majority report invalidates an answer
    Given a room with 5 players in VALIDATING for category "Stad" with letter "Ö"
    And player A answered "Örebro" and player B answered "Ölstad"
    When 3 of the 4 eligible reviewers report B's answer
    Then B's answer is invalid and scores 0
    And A's answer stays valid and scores 10

  Scenario: Å is not A
    Given the round letter is "A"
    When a player answers "Åmål" for "Stad"
    Then the answer is automatically invalid with reason "fel bokstav"

Feature: Server-enforced Pro limits
  Scenario: Free host cannot open a 50-player room
    Given a host without the Pro entitlement
    When the client requests create_room with max_players = 50
    Then the server rejects the request with error "pro_required"

Feature: No lost answers
  Scenario: App restarted mid-round
    Given a player has typed 5 answers during ANSWERING
    When the app is killed and reopened before the deadline
    Then the 5 answers are restored and submitted at round end
```

---

## 19. Open decisions for the Director

| # | Decision | Options | Default if undecided |
|---|---|---|---|
| D1 | Final app name | Bokstavsjakt · Stopp! · Ordjakt · Stad & Land (descriptive, strong for app-store search, weak as a trademark) | **Decided 2026-12-05: Kubi** (OQ-62); ids wait for BJ-300 |
| D2 | iOS at launch? | Yes (needs Apple $99/year) / later | Later (v1.1) |
| D3 | Prices | §8.3 suggestions | As suggested |
| D4 | Payments layer | RevenueCat / direct Play Billing | RevenueCat |
| D5 | Repo visibility | Private (free CI minutes limited) / public (unlimited CI) | Private |
| D6 | Staging environment | Second free Supabase project / prod with flags | Decide by ADR after checking the project limit |
| D7 | Visual direction | **Decided 2026-12-01: "Folkkonst"** (§9.2) | – |
| D8 | Public rooms timing | v2 after 60 days of moderation data / earlier | Built behind the `publicRooms` flag; the owner decides when it is on (§1.2) |

---

## 20. Backlog format (for `docs/BACKLOG.md`)

Claude Code generates the backlog in Markdown using this Jira-style structure.

**Project key:** `BJ` (Bokstavsjakt). **Epic keys:** `BJ-E01` … (map to the E01–E17 groups above, plus `BJ-E00 Foundations`, `BJ-E18 Release & store`, `BJ-E19 Quality & NFR verification`). **Story keys:** `BJ-101`, `BJ-102` … sequential, never renumbered.

````markdown
## BJ-E03 · Rooms and lobby
> Goal: players can create, join and manage rooms. Covers FR-020…FR-028.

### BJ-121 · Create room with settings (server)
- **Type:** Story · **Priority:** Highest · **Phase:** MVP · **Estimate:** 3 SP
- **Status:** TODO
- **Depends on:** BJ-105, BJ-110
- **Requirements:** FR-020, FR-021, FR-123, NFR-SEC-1, NFR-SEC-5
- **Labels:** backend, sql, security
- **Description:** As a host, I want to create a room with my chosen settings, so my friends can join.
- **Acceptance criteria:**
  1. `create_room(settings)` returns a room with a unique 6-char code from the unambiguous alphabet.
  2. A max-players value > 10 without the Pro entitlement is rejected with `pro_required`.
  3. Settings outside the allowed ranges are rejected with a typed error.
  4. Room creation is rate-limited to 10/hour/user.
  5. RLS: only members can read the room row.
- **Tests (write first):** SQL tests for 1–5; test vectors for code generation; a contract test for the payload schema.
- **Definition of Done:** §14.7
````

Rules for the backlog:
1. Order stories so that each depends only on earlier ones. Group them by phase (0 → 1 → 1.1 → 2).
2. Every story must be small enough for one push (≤ 1–2 days of work). Split larger ones.
3. Every story lists the requirement IDs it covers. At the end of `BACKLOG.md`, add a **traceability matrix** (requirement ID → story keys) proving full coverage of all FR, NFR, LEG and CNT IDs.
4. Include non-code stories as `Task` type with an assignee of *Director* (e.g. store listing, trademark search, test recruitment, price confirmation, moodboard approval).
5. Include NFR verification stories (load test, a11y audit, security review, privacy review, cost review) in `BJ-E19`.
6. Statuses: `TODO`, `IN-PROGRESS`, `BLOCKED (reason)`, `DONE`.
7. Estimates in story points (1, 2, 3, 5, 8). Nothing above 5 without splitting.

---

## 21. Glossary

| Term | Meaning |
|---|---|
| Rum (room) | A game session that players join with a code |
| Värd (host) | The player who controls the room settings |
| STOPP | The button that ends the answering phase for everyone |
| Grace period | 3 s after STOPP/timeout during which already-typed answers are still accepted |
| Validering / granskning | Peer review of answers, one category at a time |
| Rapportera | Flagging an answer as invalid |
| Känt ord | An answer found in the category dictionary |
| Pro | The one-time purchase unlocking big rooms and customisation |
| Paket | A paid themed category pack |
| Dagens utmaning | The daily challenge, the same for everyone |
| RLS | Row Level Security (Postgres access policies) |
| RPC | A server function called by the client |

---

## Changelog
| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-01 | First complete draft for backlog creation |
| 1.1 | 2026-12-01 | Visual direction decided: "Folkkonst" (§9.2 design tokens, fonts, component style, ornaments, seasonal skins; D7 closed) |
| 1.2 | 2026-12-11 | As built (BJ-407): §1.2 added (Kubi, Romania, web, Club, public rooms, owner decisions of 2026-12-10 and 2026-12-11); G4, §2.2, §6.3 (*Först klar*, server-counted STOPP), §6.6 (reports saved per tap, connected reviewers, search link), FR-041, FR-077, FR-162, §8.2–8.3, §15 and D1/D8 updated |
| 1.3 | 2026-12-13 | Smaller free rooms (BJ-467): §6 categories, FR-020, FR-121, FR-124 and §8.2 – free hosts get 6 players and 1 custom category; existing rooms keep theirs. BJ-468: pass-and-play 3–8 is Pro. BJ-470: FR-124 allows the Pro carousel on app open |
