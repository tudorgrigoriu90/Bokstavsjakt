# QA checklist (Director device tests)

PRD §13 "Manual", BJ-323. Run before every upload to a Play track (`docs/RELEASE.md`, row 5).
Copy this file's tables into the release notes for the run, or fill them here in a release
commit. Mark each row **Pass** / **Fail** with the date and the device; any Fail blocks the
release unless the Director accepts it in writing in the Notes column.

**Build:** `____` (version / versionCode) · **Tester:** `____` · **Date:** `____`

## Devices

Test on at least: one mid-range Android (e.g. 2022 Samsung A-series, NFR-PERF-2), one small phone
(≈ 5"), one large phone (≈ 7"), the lowest supported Android version available, and one device
with the system language set to English.

| Device | Android version | Screen | Pass/Fail | Date | Notes |
| ------ | --------------- | ------ | --------- | ---- | ----- |
|        |                 |        |           |      |       |

## 1. Install, onboarding, identity

| #   | Check                                                                                                | Pass/Fail | Date | Notes |
| --- | ---------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 1.1 | Fresh install → intro cards → nickname + avatar → in a friend's room in **≤ 60 s** (G1)              |           |      |       |
| 1.2 | Intro cards can be skipped; "Så spelar du" reopens them from Om appen                                |           |      |       |
| 1.3 | Age "Jag är yngre än 13" → Fritext chat unavailable in create room and Settings                      |           |      |       |
| 1.4 | Analytics consent: both buttons equal; "Nej tack" sends nothing (check PostHog live events is empty) |           |      |       |
| 1.5 | Nickname with a profanity is rejected with a friendly message                                        |           |      |       |
| 1.6 | Cold start to home ≤ 3 s on the mid-range device (NFR-PERF-2)                                        |           |      |       |

## 2. Rooms, play, validation, results

| #    | Check                                                                                                    | Pass/Fail | Date | Notes |
| ---- | -------------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 2.1  | Create room with non-default settings; lobby summary matches                                             |           |      |       |
| 2.2  | Join by typing the code; by scanning the QR code; with a password (wrong password shows an error)        |           |      |       |
| 2.3  | Host: kick (with 10-min ban), transfer host, close room; kicked player sees the right state              |           |      |       |
| 2.4  | Host goes offline > 30 s → another player becomes host automatically                                     |           |      |       |
| 2.5  | Letter reveal ≤ 2 s and skippable; reduced-motion setting removes the spin                               |           |      |       |
| 2.6  | Typing å, ä, ö on the Swedish keyboard; no lost characters with auto-correct (NFR-COMP-3)                |           |      |       |
| 2.7  | STOPP rule "Alla fält ifyllda" blocks STOPP until all filled; all players see who pressed it + 3 s grace |           |      |       |
| 2.8  | Validation: grouped duplicates ×N, "✓ Känt ord", own answer not reportable, Klar counter                 |           |      |       |
| 2.9  | Round results and game over: points match the rules by hand for one category; ties share a place         |           |      |       |
| 2.10 | Rematch keeps players and settings; Lämna returns home                                                   |           |      |       |
| 2.11 | Late join mid-game enters at the next letter reveal                                                      |           |      |       |
| 2.12 | Airplane mode for 20 s during answering → answers kept, sent after reconnect (NFR-REL-1/2)               |           |      |       |
| 2.13 | Kill the app mid-round, reopen before the deadline → answers restored (PRD §18)                          |           |      |       |
| 2.14 | No upsell anywhere from letter reveal to the podium (FR-124)                                             |           |      |       |
| 2.15 | Share card opens the share sheet and reveals no answers                                                  |           |      |       |
| 2.16 | 10+ players (use several devices/emulators): lists scroll smoothly, no jank (NFR-PERF-3)                 |           |      |       |

## 3. Chat, moderation, safety

| #   | Check                                                                                              | Pass/Fail | Date | Notes |
| --- | -------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 3.1 | Chat modes Av / Snabbfraser / Fritext behave as set; Fritext refused when an under-13 player is in |           |      |       |
| 3.2 | Free text: profanity masked, 120-char limit, 1 message / 2 s                                       |           |      |       |
| 3.3 | Report a player → confirmation; the report appears in `admin.open_reports` (runbook)               |           |      |       |
| 3.4 | Mute hides chat; block prevents joining your rooms                                                 |           |      |       |
| 3.5 | Admin ban (runbook) → banned user sees the banned state on create/join                             |           |      |       |

## 4. Daily challenge, solo, notifications

| #   | Check                                                                                        | Pass/Fail | Date | Notes |
| --- | -------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 4.1 | Daily challenge: one attempt; results with rarity; leaderboard shows top and own rank        |           |      |       |
| 4.2 | Daily changes at 00:00 Europe/Stockholm (set the device clock or wait); streak counts up     |           |      |       |
| 4.3 | Solo practice works fully offline (airplane mode)                                            |           |      |       |
| 4.4 | Reminder opt-in → OS permission → notification at the chosen time; none after turning it off |           |      |       |
| 4.5 | Notification permission denied in OS → Settings shows the explanation and link               |           |      |       |

## 5. Deep links and web

| #   | Check                                                                                                                   | Pass/Fail | Date | Notes |
| --- | ----------------------------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 5.1 | `https://<domain>/r/<CODE>` with the app installed opens the join flow directly (App Links verified)                    |           |      |       |
| 5.2 | Same link without the app → web page shows the code and the Google Play link                                            |           |      |       |
| 5.3 | `kubi://r/<CODE>` (and the old `bokstavsjakt://r/<CODE>`) opens the join flow; an invalid code shows a friendly message |           |      |       |
| 5.4 | Link opened on a fresh install → onboarding, then straight into that room                                               |           |      |       |
| 5.5 | Privacy policy and terms pages load (sv and en) from the app's Om appen screen                                          |           |      |       |

## 6. Store purchase and restore (test track, licence tester account)

The nightly Maestro run (`app/e2e`, BJ-318) cannot buy: Play Billing needs a signed build from a
test track and a licence tester account. This section is the purchase end-to-end check (PRD §13).

| #   | Check                                                                            | Pass/Fail | Date | Notes |
| --- | -------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 6.1 | Store shows localised prices incl. VAT from Google Play (no hard-coded price)    |           |      |       |
| 6.2 | Buy Pro → "Tack! Pro är upplåst." → create a 50-player room succeeds             |           |      |       |
| 6.3 | Cancel a purchase → friendly message, nothing unlocked                           |           |      |       |
| 6.4 | Uninstall/reinstall (new anonymous user) → "Återställ köp" restores Pro          |           |      |       |
| 6.5 | Refund/revoke in Play Console → Pro removed server-side after the webhook        |           |      |       |
| 6.6 | Free host at 10 players sees the calm "Med Pro: upp till 50." note, nothing more |           |      |       |

## 7. Settings, privacy, data

| #   | Check                                                                                                      | Pass/Fail | Date | Notes |
| --- | ---------------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 7.1 | Export my data → JSON in the share sheet contains profile, stats, sets, reports authored                   |           |      |       |
| 7.2 | "Radera mina data" in ≤ 2 taps from Settings → app back to onboarding; old nickname gone from leaderboards |           |      |       |
| 7.3 | Analytics consent toggle on/off takes effect immediately                                                   |           |      |       |
| 7.4 | Language Svenska ↔ English switches all text; no untranslated strings                                      |           |      |       |
| 7.5 | Dark mode Auto/Ljust/Mörkt; all screens readable                                                           |           |      |       |
| 7.6 | Om appen: version, policy, terms, licences, contact e-mail                                                 |           |      |       |
| 7.7 | Old app version below `min_version` → "Dags att uppdatera" blocks play (NFR-REL-6)                         |           |      |       |

## 8. Accessibility (TalkBack)

| #   | Check                                                                                               | Pass/Fail | Date | Notes |
| --- | --------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 8.1 | TalkBack on: complete onboarding, create a room, play a round, validate, see results — all by voice |           |      |       |
| 8.2 | Every button has a Swedish label; no "button 1" / unlabeled icons                                   |           |      |       |
| 8.3 | Valid/invalid announced with words, not colour only                                                 |           |      |       |
| 8.4 | System font size 200 %: no clipped critical UI (STOPP, timer, Klar)                                 |           |      |       |
| 8.5 | Remove animations (system) → reduced motion respected                                               |           |      |       |

## 9. Acceptance scenarios (PRD §18, manual)

| #   | Scenario                                                                                                                                                                  | Pass/Fail | Date | Notes |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---- | ----- |
| 9.1 | **Majority report invalidates:** 5 players, letter Ö, category Stad; A answers "Örebro", B "Ölstad"; 3 of the 4 eligible reviewers report B → B invalid 0 p, A valid 10 p |           |      |       |
| 9.2 | **Å is not A:** letter A, a player answers "Åmål" for Stad → automatically invalid "fel bokstav", not reportable                                                          |           |      |       |
| 9.3 | **Server-enforced Pro limit:** a host without Pro cannot open a 50-player room (UI stops at 10; a forged request is rejected `pro_required` — see the SQL test)           |           |      |       |
| 9.4 | **No lost answers:** type 5 answers, kill the app, reopen before the deadline → the 5 answers are restored and submitted at round end                                     |           |      |       |

## 10. Performance (NFR-PERF-2, NFR-PERF-3, BJ-322)

Measure on the mid-range device from "Devices" with a **release** build (`android-release.yml`
artifact), not a debug or Expo Go build. Write the measured number in Notes.

Automated already: `app/test/perf/lists.test.tsx` fails if the lobby, validation, round-results
or game-over list stops being virtualised with 50 players, or if the answering screen starts
rendering per-player UI.

| #    | Check                                                                                                                                                                                                                                      | Pass/Fail | Date | Notes |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- | ---- | ----- |
| 10.1 | Cold start ≤ 3 s to an interactive Home: force-stop, then `adb shell am start -W -n se.nyttaai.kubi/.MainActivity` (TotalTime), and confirm the Home buttons respond; median of 5                                                          |           |      |       |
| 10.2 | Room as full as possible (Pro host, 50 slots; join from every phone/emulator available, record the player count in Notes): answering holds 60 fps while typing, per Developer options → Profile HWUI rendering (bars under the green line) |           |      |       |
| 10.3 | Same room: scroll the validation list and the lobby/results/game-over lists quickly; no dropped-frame bursts, no blank rows that persist                                                                                                   |           |      |       |
| 10.4 | Android Studio profiler (or `adb shell dumpsys gfxinfo se.nyttaai.kubi`): janky frames < 5 % over one full round                                                                                                                           |           |      |       |
