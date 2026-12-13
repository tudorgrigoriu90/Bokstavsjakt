# Bokstavsjakt client ↔ server contract (v1)

This is the shared contract between `supabase/` (implements it), `packages/protocol` (zod schemas
for it) and `app/` (calls it). Change it in the same push as the code, and bump
`PROTOCOL_VERSION` (and `app_config.min_version`) for breaking changes (NFR-REL-6).

`PROTOCOL_VERSION = 23` (23: `get_daily` says when today's attempt started and how many seconds are left)

Version history:

- 1: initial contract.
- 2 (BJ-336): `ReviewGroup.outcome`, the decided outcome of a closed review category.
- 3 (BJ-337): `room_status`.
- 4 (BJ-272): `get_extended_stats` (Pro extended stats); `Stats.extended`, which the server never
  sent, is removed.
- 5 (BJ-351): `ProfileSettings.uiLanguage` accepts `ro`.
- 6 (BJ-354): `Lang` adds `ro` (Romanian rooms, OQ-69); `ProfileSettings.gameLanguage` and
  `friendsLeaderboard`.
- 7 (BJ-361): `get_daily`, `submit_daily` and `get_daily_leaderboard` take an optional
  `lang: Lang` (default `sv`): one daily challenge, leaderboard and streak per country (OQ-70).
- 8 (BJ-160): `list_public_rooms` and `quick_play` (behind the `publicRooms` flag); error codes
  `feature_disabled` and `age_required`. Additive, so `app_config.min_version` stays.
- 9 (BJ-340): `get_entitlements` adds `club` and `clubExpiresAt` (the Club subscription, ADR 0009).
  Not additive for a strict client: both fields are required. The app accepts the protocol 8
  answer as well and reads it as "not in Club" (BJ-369), so it may be deployed before the
  migration. A build older than protocol 9 rejects the new answer; the server-side fix is open
  (`PROJECT_AUDIT_REPORT.md`, "Review of work after the audit").
- 10 (BJ-342): `get_league` (Club leagues per season, Bronze → Diamond); error code
  `club_required`; `export_my_data` adds `leagues` and `leagueHistory`.
- 11 (BJ-343): `create_private_league`, `join_private_league`, `leave_private_league`,
  `get_private_leagues`; error codes `league_not_found`, `league_full`, `league_limit`;
  `export_my_data` adds `privateLeagues`.
- 12 (BJ-344): `get_wrapped` (the Club member's year, in December and January);
  `Stats.shieldsLeft` (Club streak shields left this month); Club also opens `get_extended_stats`;
  `export_my_data` adds `streakShields`.
- 13 (BJ-223): `get_friends`, `send_friend_request`, `respond_friend_request`, `remove_friend`,
  `invite_friend`, `get_room_invites`, `dismiss_room_invite`; error codes `friend_not_allowed`,
  `friend_limit`; `export_my_data` adds `friends` and `roomInvites`.
- 14 (BJ-241): `set_push_token` (opt-in invite pushes); `export_my_data` adds `pushToken`.
- 15 (BJ-375): `set_report` (each report tap is stored at once; "Klar" only says done).
- 16 (BJ-383): `RoomInfo.isPublic` (optional for older servers): the lobby labels a public room
  and hides the password and free-chat settings the server refuses there.
- 17 (BJ-387): `PlayerView.nickname` is at most 20 code points (16 + a "#2"…"#50" suffix),
  not 32 UTF-16 units, so an emoji nickname with a suffix always parses.
- 18 (BJ-390): `press_stop` takes `{ roomId, roundId, answers, idempotencyKey }` instead of a
  claimed `filledCount`; the server stores the sheet and counts the filled fields itself.
- 19 (BJ-400): `start_game` takes an optional `expectedVersion`, and `advance_room` acts with host
  powers only when it carries `expectedVersion` (a repeated tap never skips two screens). The
  COLLECTING guard reads the grace stored on the round; a restarted letter pool never repeats the
  last letter; leaving or being kicked during VALIDATING re-checks "everyone is done";
  `submit_daily` accepts the previous day for 60 s after local midnight; wrong room passwords are
  also capped per room for all players together (`limits.roomPasswordFailures`, 30 per window).
- 20 (BJ-405): the daily challenge cannot be farmed. `DailyResult.final` is false until the day
  is final, and points, total and rank are then 0 / 0 / null. `get_daily_leaderboard` is empty
  with `final: false` until then. `get_daily({ start: true })` records when the player pressed
  Start; `submit_daily` answers `wrong_state` without a start and `too_late` more than 90 + 10 s
  after it. BJ-415 (owner decision 2026-12-11, no version bump): before midnight the total, rank
  and the leaderboard are intermediate (`final: false`); only the points per answer stay 0 until
  the day is final.
- 21 (BJ-416): `StopRule` gains `any_filled` ("first done"): a player with at least one answer
  may press STOPP, and the first STOPP ends the round for everyone (3 s grace). An older client
  cannot parse a room that uses it, so `app_config.min_version` follows the release.
- 22 (BJ-425): the country registry. `Lang`, `ProfileSettings.uiLanguage` and the `lang` of
  `set_push_token` are any two lower-case letters (`^[a-z]{2}$`) instead of a fixed list, so a
  new country is data and never a protocol change again. Which codes exist is decided by the
  registry: `packages/game-core/src/languages/<code>.json` on the client, `public.languages`
  (countries) and `public.ui_languages` (app languages) on the server. The server answers
  `invalid_payload` / `invalid_settings` for a code it does not have, as before. A client hides
  a room, a country or a stored setting of a code it does not know (`isLanguageCode`). A country
  is listed in the app when its registry row says `enabled`; `flags["country.<code>"]` in
  `get_app_config` overrides that per country. A build older than protocol 22 cannot parse a
  room of a country it does not list; rooms of Sweden and Romania are unchanged for it.
- 23 (BJ-472): `get_daily` also returns `startedAt` and `secondsLeft` (server clock) while
  today's attempt is started and not played, so the app resumes it or says it is used. Additive:
  older apps ignore both.

## 1. Conventions

- Every RPC is a Postgres function in schema `public`: `fn(p jsonb) returns jsonb`, called with
  `supabase.rpc('fn', { p })`. It is `security definer`, `set search_path = ''`, reads the caller
  from `auth.uid()`, and is granted to `authenticated` only.
- Payload keys are camelCase. **Unknown keys are rejected** on both sides (`invalid_payload`):
  the client validates with the zod schema before sending; the server checks keys and types
  again (NFR-SEC-9).
- **Answers and Realtime events are read tolerantly (BJ-379):** the app drops keys it does not
  know in an RPC answer or event (`safeParseTolerant` in `packages/protocol`), so an additive
  server change never breaks an installed app. A missing key, a wrong type or an unknown event
  `type` is still `invalid_response` / a dropped event.
- Errors: `raise exception '<code>' using errcode = 'P0001', detail = '<json or text>'`. The client
  reads `error.message` as the code. Codes are listed in §5.
- Times are ISO-8601 UTC strings. Every snapshot carries `serverNow` so the client can compute
  its clock offset; clients never send timer ticks (PRD §6.3).
- Every state-changing call is idempotent and, where it targets a room, may carry
  `expectedVersion`; a stale version returns the current snapshot instead of mutating
  (NFR-REL-3).

## 2. Shared shapes

```ts
type Lang = string; // a country code of the registry, ^[a-z]{2}$: 'sv', 'ro', … (protocol 22)
type RoomState =
  | 'LOBBY'
  | 'LETTER_REVEAL'
  | 'ANSWERING'
  | 'COLLECTING'
  | 'VALIDATING'
  | 'ROUND_RESULTS'
  | 'GAME_OVER'
  | 'CLOSED';
type TimePreset = 'snabb' | 'normal' | 'lugn' | 'mycket_lugn'; // 60 | 90 | 120 | 180 s
type StopRule = 'all_filled' | 'half_filled' | 'any_filled' | 'time_only';
type ReviewTimer = 10 | 20 | 30 | 0; // 0 = "Värden går vidare"
type ChatMode = 'off' | 'phrases' | 'free';

interface Category {
  id: string | null; // library id ("klassiker.stad") or pack id; null for custom
  name: string; // 2–30 chars, shown as-is
  custom: boolean; // true = typed by the host (counts toward the free limit of 3)
  dict: string | null; // dictionary type for "Känt ord" ("stad", "djur", …) or null
}

interface RoomSettings {
  language: Lang; // 'sv'
  maxPlayers: number; // 2–6 free (a room keeps a larger size it already has), 2–50 Pro host
  rounds: number; // 1–20, default 5
  timePreset: TimePreset; // default 'normal'
  stopRule: StopRule; // default 'all_filled'
  letters: string[]; // subset of the alphabet, ≥ 1; default = all but Q W X Z
  categories: Category[]; // 3–15, default 8 classics; names unique case-insensitively
  reviewTimer: ReviewTimer; // default 20
  hostOverride: boolean; // default false
  chatMode: ChatMode; // default 'phrases'
  soleSurvivorBonus: boolean; // "Ensam kvar" 15 p, default false
  lateJoinScore: 'zero' | 'lowest'; // default 'zero'
}

interface PlayerView {
  userId: string;
  nickname: string;
  avatar: string;
  isHost: boolean;
  showProBadge: boolean;
  isConnected: boolean;
  scoreTotal: number;
  joinedAt: string;
  lastRoundPoints: number | null;
}

interface RoundView {
  id: string;
  number: number;
  letter: string;
  categories: Category[];
  startedAt: string | null;
  deadlineAt: string | null; // answering deadline
  stoppedBy: string | null;
  graceUntil: string | null;
  reviewCategoryIndex: number | null;
  reviewDeadlineAt: string | null;
  reviewDoneCount: number;
  eligibleReviewers: number;
}

interface RoomSnapshot {
  protocolVersion: number;
  serverNow: string;
  room: {
    id: string;
    code: string;
    hostId: string;
    state: RoomState;
    stateVersion: number;
    settings: RoomSettings;
    hasPassword: boolean;
    currentRound: number;
    totalRounds: number;
    deadlineAt: string | null;
    hostIsPro: boolean;
    isPublic?: boolean; // protocol 16 (BJ-383): a public room (Snabbspel)
  };
  players: PlayerView[];
  round: RoundView | null;
  me: { userId: string; submitted: boolean; reviewDoneForCurrent: boolean; isHost: boolean };
  results: RoundResult[] | null; // filled in ROUND_RESULTS and GAME_OVER
}

interface RoundResult {
  roundNumber: number;
  letter: string;
  players: {
    userId: string;
    points: number;
    total: number;
    rank: number;
    prevRank: number | null;
  }[];
  categories: {
    index: number;
    name: string;
    answers: {
      userId: string;
      text: string;
      valid: boolean;
      points: number;
      reason: 'empty' | 'wrong_letter' | 'reported' | 'profanity' | 'host' | null;
      reports: number;
      hostOverride: boolean | null;
    }[];
  }[];
}

interface ReviewGroup {
  // one card in the validation screen
  key: string; // normalised form of the group
  display: string; // the first author's original text (profanity masked)
  userIds: string[]; // authors (×N badge = length)
  knownWord: boolean; // "✓ Känt ord"
  autoInvalid: 'wrong_letter' | 'profanity' | null; // struck through, not reportable
  outcome: { valid: boolean; reports: number } | null; // protocol 2: set once the category closed
}

// Added in BJ-113 (packages/protocol is the executable form of these shapes).
interface ProfileSettings {
  // every key optional; unknown keys rejected
  uiLanguage?: string; // an app language, ^[a-z]{2}$: 'sv', 'en', 'ro', … (protocol 22)
  gameLanguage?: Lang; // protocol 6: the game country (OQ-70)
  friendsLeaderboard?: boolean; // protocol 6: daily friends leaderboard opt-in (BJ-349)
  sound?: boolean;
  music?: boolean;
  haptics?: boolean;
  analyticsConsent?: boolean;
  chatDefault?: ChatMode;
  reminderTime?: string | null; // "HH:MM", Europe/Stockholm
}

interface Profile {
  userId: string;
  nickname: string | null; // 2–16 chars; null until chosen
  avatar: string | null; // avatar id (lower-case slug)
  ageConfirmed: boolean;
  showProBadge: boolean;
  settings: ProfileSettings;
  createdAt: string;
}

interface CategorySet {
  id: string;
  name: string; // 2–30 chars (OQ-14)
  categories: Category[]; // 3–15
  updatedAt: string;
}

interface DailyResult {
  date: string; // YYYY-MM-DD, Europe/Stockholm
  letter: string;
  answers: { text: string; valid: boolean; points: number }[]; // own answers, 10/7/4/0
  total: number;
  rank: number | null;
  players: number;
  streak: number;
}

interface Row {
  rank: number;
  userId: string;
  nickname: string;
  avatar: string;
  points: number;
}

interface Stats {
  gamesPlayed: number;
  wins: number;
  averageRoundPoints: number;
  bestRound: number;
  mostUsedLetter: string | null;
  dailyStreak: number;
}

interface ExtendedStats {
  // Pro only (FR-131, protocol 4)
  categories: { categoryId: string; name: string; rounds: number; valid: number; rate: number }[]; // ≤ 50, rate 0–1
  rarestAnswers: {
    text: string;
    categoryId: string;
    category: string;
    letter: string;
    seenCount: number;
  }[]; // ≤ 10, own answers
  headToHead: {
    userId: string;
    nickname: string;
    avatar: string;
    games: number;
    wins: number;
    losses: number;
    draws: number;
  }[]; // ≤ 10
}
```

Wire formats: ids (users, rooms, rounds, sets, idempotency keys) are UUIDs; timestamps are
ISO-8601 with an offset (`Z` or `+00:00`); answers are at most 40 code points; chat text 1–120
characters; a report `snapshot` at most 2000 characters; `send_reaction.emoji` is checked by the
server against the content set (`REACTION_EMOJI`, BJ-220). `export_my_data` returns a free-form
JSON object.

## 3. RPCs

| RPC                      | Payload `p`                                                          | Returns                                                                                                     | Notes / errors                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ensure_profile`         | `{}`                                                                 | `Profile`                                                                                                   | Creates the profile row for the anonymous user.                                                                                                                                                                                                                                                                                                                                                  |
| `update_profile`         | `{ nickname?, avatar?, ageConfirmed?, showProBadge?, settings? }`    | `Profile`                                                                                                   | `invalid_nickname`, `profanity`, `invalid_avatar`                                                                                                                                                                                                                                                                                                                                                |
| `get_app_config`         | `{ appVersion }`                                                     | `{ minVersion, recommendedVersion, flags, updateRequired, updateRecommended }`                              | NFR-REL-6                                                                                                                                                                                                                                                                                                                                                                                        |
| `get_entitlements`       | `{}`                                                                 | `{ pro, packs: string[], allPacks, club, clubExpiresAt }`                                                   | FR-121; `club` = the subscription (BJ-340, ADR 0009), active until `clubExpiresAt`. **Writes:** it also claims the caller's due Club drops (`bj.claim_club_drops`, BJ-341), so it is not a pure read                                                                                                                                                                                             |
| `create_room`            | `{ settings, password? }`                                            | `RoomSnapshot`                                                                                              | `pro_required`, `invalid_settings`, `custom_category_limit`, `profanity`, `pack_required`, `rate_limited`, `banned`                                                                                                                                                                                                                                                                              |
| `join_room`              | `{ code, password? }`                                                | `RoomSnapshot`                                                                                              | `room_not_found`, `room_closed`, `password_required`, `wrong_password`, `room_full`, `kicked`, `blocked`, `rate_limited`, `banned`                                                                                                                                                                                                                                                               |
| `leave_room`             | `{ roomId }`                                                         | `{ ok: true }`                                                                                              |                                                                                                                                                                                                                                                                                                                                                                                                  |
| `heartbeat`              | `{ roomId }`                                                         | `{ stateVersion, serverNow }`                                                                               | Every 10 s while in a room; drives `isConnected` and host migration (> 90 s, `room_timing.hostTimeoutSeconds`).                                                                                                                                                                                                                                                                                  |
| `get_room_snapshot`      | `{ roomId }`                                                         | `RoomSnapshot`                                                                                              | `not_member`                                                                                                                                                                                                                                                                                                                                                                                     |
| `update_room_settings`   | `{ roomId, settings, password? }` (`password: null` removes it)      | `RoomSnapshot`                                                                                              | `not_host`, `wrong_state`, plus create_room errors                                                                                                                                                                                                                                                                                                                                               |
| `kick_player`            | `{ roomId, userId, ban }`                                            | `RoomSnapshot`                                                                                              | `ban` = 10 min ban from the room. `not_host`, `cannot_kick_self`                                                                                                                                                                                                                                                                                                                                 |
| `transfer_host`          | `{ roomId, userId }`                                                 | `RoomSnapshot`                                                                                              | `not_host`, `not_member`                                                                                                                                                                                                                                                                                                                                                                         |
| `close_room`             | `{ roomId }`                                                         | `{ ok: true }`                                                                                              | `not_host`                                                                                                                                                                                                                                                                                                                                                                                       |
| `start_game`             | `{ roomId, expectedVersion? }`                                       | `RoomSnapshot`                                                                                              | `not_host`, `not_enough_players` (< 2), `wrong_state`                                                                                                                                                                                                                                                                                                                                            |
| `advance_room`           | `{ roomId, expectedVersion? }`                                       | `RoomSnapshot`                                                                                              | Anyone may call; the server checks deadlines / all-done conditions.                                                                                                                                                                                                                                                                                                                              |
| `press_stop`             | `{ roomId, roundId, answers, idempotencyKey }`                       | `RoomSnapshot`                                                                                              | `stop_not_allowed` (rule not met or `time_only`), `wrong_state`. The answers are stored as by `submit_answers` (same key = no-op) and the server counts the filled fields; a call without answers is `stop_not_allowed`.                                                                                                                                                                         |
| `submit_answers`         | `{ roomId, roundId, answers: string[], idempotencyKey }`             | `{ accepted: boolean, receivedAt }`                                                                         | One per player per round; resubmits with the same key are no-ops. `too_late` after deadline + 3 s grace.                                                                                                                                                                                                                                                                                         |
| `get_review`             | `{ roomId, roundId, categoryIndex }`                                 | `{ categoryIndex, groups: ReviewGroup[] }`                                                                  | Only from VALIDATING on; `answers_hidden` before. `outcome` set per group once the category closed (BJ-336).                                                                                                                                                                                                                                                                                     |
| `submit_reviews`         | `{ roomId, roundId, categoryIndex, reportedUserIds: string[] }`      | `{ doneCount, eligible }`                                                                                   | One per player per category ("Klar"); own answer ignored.                                                                                                                                                                                                                                                                                                                                        |
| `set_report`             | `{ roomId, roundId, categoryIndex, userId, reported: boolean }`      | `OkResponse`                                                                                                | BJ-375, protocol 15. One report tap for the open category, stored (or removed) at once and counted when the category closes, whether or not the reviewer presses "Klar". Own, empty and auto-invalid answers → `invalid_payload`; a closed category → `too_late`.                                                                                                                                |
| `host_override`          | `{ roomId, roundId, categoryIndex, userId, valid: boolean \| null }` | `{ ok: true }`                                                                                              | BJ-184; VALIDATING only. `override_disabled`, `not_host`, `wrong_state`; own/empty/auto-invalid answer → `invalid_payload {field: userId}`                                                                                                                                                                                                                                                       |
| `rematch`                | `{ roomId }`                                                         | `RoomSnapshot`                                                                                              | GAME_OVER → LOBBY, scores reset. `not_host`                                                                                                                                                                                                                                                                                                                                                      |
| `send_chat`              | `{ roomId, text? , phraseId? }` (exactly one)                        | `{ ok: true }`                                                                                              | Ephemeral broadcast only. `chat_off`, `phrases_only`, `chat_muted`, `rate_limited` (1 / 2 s), `wrong_state` (answering), `profanity` → masked, not error                                                                                                                                                                                                                                         |
| `send_reaction`          | `{ roomId, emoji }`                                                  | `{ ok: true }`                                                                                              | Fixed emoji set; `rate_limited`                                                                                                                                                                                                                                                                                                                                                                  |
| `report_player`          | `{ targetId, roomId?, reason, snapshot? }`                           | `{ ok: true }`                                                                                              | reason: `nickname` `chat` `answers` `behaviour` `other`; 20 / day. `roomId` must be a room both shared in the last 7 days (else `invalid_payload`); only reports from such players count towards auto-mute (BJ-389)                                                                                                                                                                              |
| `set_block`              | `{ userId, kind: 'mute' \| 'block' \| null }`                        | `{ ok: true }`                                                                                              | null removes                                                                                                                                                                                                                                                                                                                                                                                     |
| `list_blocks`            | `{}`                                                                 | `{ blocks: { userId, nickname, kind }[] }`                                                                  |                                                                                                                                                                                                                                                                                                                                                                                                  |
| `list_category_sets`     | `{}`                                                                 | `{ sets: CategorySet[] }`                                                                                   | Pro                                                                                                                                                                                                                                                                                                                                                                                              |
| `save_category_set`      | `{ id?, name, categories }`                                          | `CategorySet`                                                                                               | `pro_required`, `set_limit` (50), `invalid_settings`                                                                                                                                                                                                                                                                                                                                             |
| `delete_category_set`    | `{ id }`                                                             | `{ ok: true }`                                                                                              |                                                                                                                                                                                                                                                                                                                                                                                                  |
| `get_daily`              | `{ lang?, start? }`                                                  | `{ date, letter, categories, played, result?, startedAt?, secondsLeft? }`                                   | Europe/Stockholm day                                                                                                                                                                                                                                                                                                                                                                             |
| `submit_daily`           | `{ date, answers: string[], idempotencyKey, lang? }`                 | `DailyResult`                                                                                               | `already_played`, `wrong_day`, `wrong_state` (not started), `too_late` (> 100 s after Start)                                                                                                                                                                                                                                                                                                     |
| `get_daily_leaderboard`  | `{ date, lang? }`                                                    | `{ top, me, friends, final }` (intermediate until final)                                                    |                                                                                                                                                                                                                                                                                                                                                                                                  |
| `get_my_stats`           | `{}`                                                                 | `Stats`                                                                                                     |                                                                                                                                                                                                                                                                                                                                                                                                  |
| `get_extended_stats`     | `{}`                                                                 | `ExtendedStats`                                                                                             | BJ-272, Pro; `pro_required`                                                                                                                                                                                                                                                                                                                                                                      |
| `export_my_data`         | `{}`                                                                 | JSON of everything stored about the caller                                                                  | FR-112                                                                                                                                                                                                                                                                                                                                                                                           |
| `delete_my_data`         | `{}`                                                                 | `{ ok: true }`                                                                                              | FR-111; also deletes `auth.users` row                                                                                                                                                                                                                                                                                                                                                            |
| `room_status`            | `{ codes: string[] }` (1–5 room codes)                               | `{ rooms: { code, open, playerCount }[] }`                                                                  | BJ-337, for "Senaste rum" (BJ-142); read-only; `rate_limited` (20 / h)                                                                                                                                                                                                                                                                                                                           |
| `list_public_rooms`      | `{ lang? }`                                                          | `{ rooms: { code, playerCount, maxPlayers, inGame, rounds, categoryCount }[] }`                             | BJ-160, protocol 8. Open public rooms with space in the language, fullest first (≤ 20). `feature_disabled` (flag `publicRooms` off), `age_required` (no 13+ confirmation)                                                                                                                                                                                                                        |
| `quick_play`             | `{ lang? }`                                                          | `RoomSnapshot`                                                                                              | BJ-160, protocol 8. Snabbspel: joins the fullest open public room with space, else opens a public room (default settings, phrases-only, no password). Skips rooms the caller left in the last 10 min and lobbies older than 3 min; a lost last seat tries the next room (BJ-382). `feature_disabled`, `age_required`, `rate_limited` (join budget, or room-creation budget when it opens a room) |
| `get_league`             | `{ lang? }`                                                          | `{ season, endsAt, tier, table: Row[] ≤ 50, me: Row, promote, relegate, last }`                             | BJ-342, protocol 10. The caller's Club league this season (a calendar month in the game country); joins Bronze on first use. `club_required` without an active Club                                                                                                                                                                                                                              |
| `create_private_league`  | `{ name, lang? }`                                                    | `PrivateLeague`                                                                                             | BJ-343, protocol 11. Club only (`club_required`); name 2–24 characters after trimming (`invalid_payload`), `profanity`, `banned`, `league_limit` (10 per player)                                                                                                                                                                                                                                 |
| `join_private_league`    | `{ code }`                                                           | `PrivateLeague`                                                                                             | BJ-343. Anyone; case-insensitive, idempotent. `league_not_found`, `blocked` (a block either way with any member), `banned`, `league_full` (50), `league_limit`                                                                                                                                                                                                                                   |
| `leave_private_league`   | `{ leagueId }`                                                       | `{ ok: true }`                                                                                              | BJ-343. `not_member`; the last member out deletes the league                                                                                                                                                                                                                                                                                                                                     |
| `get_private_leagues`    | `{}`                                                                 | `{ leagues: PrivateLeague[] }`                                                                              | BJ-343. `PrivateLeague = { id, code, name, lang, week, table: Row[] }`: daily points Monday–Sunday in the league's country; members the caller blocked are hidden                                                                                                                                                                                                                                |
| `get_wrapped`            | `{}`                                                                 | `{ year, daysPlayed, dailyPoints, bestDailyRank, longestStreak, shieldsUsed, bestLeague, rareAnswers ≤ 3 }` | BJ-344, protocol 12. Club only (`club_required`), 1 December – 31 January (`wrong_state`). The caller's own data only: no other player's answers or nicknames                                                                                                                                                                                                                                    |
| `get_friends`            | `{}`                                                                 | `{ friends, incoming, outgoing, suggestions ≤ 20 }`                                                         | BJ-223, protocol 13. Each entry is `{ userId, nickname, avatar }` plus `since`, `createdAt` or `lastPlayedAt`. Suggestions are co-players of the last 30 days who are not friends, not asked and not blocked either way                                                                                                                                                                          |
| `send_friend_request`    | `{ userId }`                                                         | `{ status: 'pending' \| 'accepted' }`                                                                       | BJ-223. Only to someone you shared a room with in the last 30 days and with no block either way (`friend_not_allowed`); `banned`; `friend_limit` (100 friends and open requests). A request both ways is accepted at once; idempotent                                                                                                                                                            |
| `respond_friend_request` | `{ userId, accept }`                                                 | `OkResponse`                                                                                                | BJ-223. No pending request from `userId` → `invalid_payload`                                                                                                                                                                                                                                                                                                                                     |
| `remove_friend`          | `{ userId }`                                                         | `OkResponse`                                                                                                | BJ-223. Ends a friendship or cancels my own request; idempotent                                                                                                                                                                                                                                                                                                                                  |
| `invite_friend`          | `{ roomId, userId }`                                                 | `OkResponse`                                                                                                | BJ-223. `room_not_found` (closed), `not_member` (no seat), `friend_not_allowed` (not a friend, a block either way, or the host blocked them); re-inviting refreshes the invite                                                                                                                                                                                                                   |
| `get_room_invites`       | `{}`                                                                 | `{ invites: { roomId, code, userId, nickname, avatar, createdAt }[] }`                                      | BJ-223. Invites of the last hour from friends to open rooms I am not in                                                                                                                                                                                                                                                                                                                          |
| `dismiss_room_invite`    | `{ roomId, userId }`                                                 | `OkResponse`                                                                                                | BJ-223; idempotent                                                                                                                                                                                                                                                                                                                                                                               |
| `set_push_token`         | `{ token: string \| null, lang? }`                                   | `OkResponse`                                                                                                | BJ-241, protocol 14. An Expo push token, sent only after the player turns invite pushes on (`invalid_payload` otherwise); `null` deletes it and anything queued. A token registered by another account moves to the caller. `invite_friend` then queues at most one push per friend per 10 minutes                                                                                               |

## 4. Realtime (Supabase Broadcast)

- One private channel per room: topic `room:<roomId>`. Authorised by an RLS policy on
  `realtime.messages` that checks membership in `room_players`.
- Server functions send with `realtime.send(payload, event, topic, true)`. Every payload is
  `{ type, roomId, stateVersion, payload }` and is validated with the protocol schema on receipt.
  Supabase Realtime adds its own message `id` to every sent payload; clients remove that key
  before validation (`app/src/realtime/supabaseChannel.ts`), since the envelope schema is strict.

| `type`            | `payload`                                             | Sent when                                                       |
| ----------------- | ----------------------------------------------------- | --------------------------------------------------------------- |
| `state_changed`   | `RoomSnapshot` minus `me`                             | Every state transition and every lobby change (settings, host). |
| `player_joined`   | `PlayerView`                                          | join / rejoin                                                   |
| `player_left`     | `{ userId, reason: 'left' \| 'kicked' \| 'timeout' }` | leave, kick                                                     |
| `stop_pressed`    | `{ userId, nickname, graceUntil }`                    | STOPP or timeout (userId null on timeout)                       |
| `review_progress` | `{ categoryIndex, doneCount, eligible }`              | `doneCount` reaches a new 10 % milestone of `eligible` (≤ 10)   |
| `chat`            | `{ userId, text \| null, phraseId \| null, sentAt }`  | chat                                                            |
| `reaction`        | `{ userId, emoji }`                                   | reaction                                                        |

Message budget (NFR-PERF-4, BJ-312, [CAPACITY.md](CAPACITY.md)):

- `review_progress` is coalesced: it is sent only when `doneCount` reaches
  `ceil(k × eligible / 10)` for a new k = 1…10, so at most 10 per category whatever the room size.
  The final count (`doneCount = eligible`) is always sent; clients show the last value received.
- `chat` and `reaction` together are capped at 1 event per second per room, in addition to the
  per-user limits; `send_chat` / `send_reaction` beyond the room cap fail with `rate_limited`.

Request budget (BJ-345, NFR-SEC-5): before every API request of a signed-in user, the server
counts it in `app_config.limits`: at most `requestsPerMinute` (60) per RPC and
`requestsPerMinuteTotal` (240) in total in a sliding minute, else `rate_limited`
`{"action": "requests"}`; RPCs listed in `rpcLimits` (`update_profile` 120 / h, `set_block`,
`save_category_set`, `delete_category_set` 60 / h, `export_my_data` 10 / day) also have their own
limit, else `rate_limited` `{"action": "<rpc name>"}`. Read-only requests, the service role and
`get_app_config` are not counted. Normal play (a heartbeat every 10 s, a round) is far below it.
RPCs must be called with POST: a GET or HEAD to `/rpc/*` (other than `get_app_config`) is
`invalid_payload` `{"field": "method"}` (BJ-391). Failing calls count too: a count-min sketch of
sequences (not rolled back with the request) allows `requestsPerMinuteSketch` (300) requests per
user between the per-minute marks of the `bj-request-sketch-mark` cron job, else `rate_limited`
`{"action": "requests"}`; with no mark in the last 3 minutes the sketch is skipped.

Versioning: the server bumps `stateVersion` only on state transitions / lobby changes
(`state_changed`) and on player joins/leaves (`player_joined`, `player_left`). Every other event
(`stop_pressed`, `review_progress`, `chat`, `reaction`) is sent at the current version.

The client (`app/src/realtime/roomReducer.ts`) applies these rules:

- `state_changed` is applied when its version is newer than the known one, otherwise ignored.
- Any other event with `stateVersion < known` is stale and ignored.
- `stateVersion > known + 1` (a gap) re-fetches `get_room_snapshot`.
- `stateVersion = known + 1` is accepted only for `player_joined` / `player_left` (their own
  bump); for any other event it means a missed message and also re-fetches the snapshot.
- `player_joined` / `player_left` at the known version (sent right after a `state_changed` with
  the same version) are applied idempotently.

## 5. Error codes

`invalid_payload`, `not_authenticated`, `banned`, `rate_limited`, `invalid_settings`,
`invalid_nickname`, `invalid_avatar`, `profanity`, `pro_required`, `pack_required`,
`custom_category_limit`, `set_limit`, `room_not_found`, `room_closed`, `room_full`,
`password_required`, `wrong_password`, `kicked`, `blocked`, `not_member`, `not_host`,
`cannot_kick_self`, `wrong_state`, `not_enough_players`, `stop_not_allowed`, `too_late`,
`answers_hidden`, `override_disabled`, `chat_off`, `phrases_only`, `chat_muted`,
`already_played`, `wrong_day`, `update_required`, `feature_disabled`, `age_required`.

## 6. Server behaviour notes (implemented in `supabase/`)

- **Error details.** Settings errors (`invalid_settings`, `pro_required`, `custom_category_limit`,
  `pack_required`, `profanity`) carry `detail = {"field": "<path>"}` with game-core's
  `validateSettings` paths (`maxPlayers`, `categories`, `categories.3`, `categories.3.name`,
  `password`, …); the first problem in field order wins. `invalid_payload` carries
  `{"unknownKey" | "missingKey" | "badType": "<key>"}`.
- **Settings are canonicalised.** Keys missing from `settings` take the defaults of §2. Library
  categories (`custom: false`) must have a known `id`; the server replaces their `name` and `dict`
  with the library's, so the snapshot always shows the canonical values. Custom categories are
  stored with `id: null, dict: null`; their names must already be trimmed (no surrounding
  whitespace), as in game-core.
- **Pack categories** are library ids `<packId>.<slug>`; they need the `pack_<packId>` or
  `all_packs` entitlement of the host (`pack_required`).
- **Errors that must still count.** `join_room` returns its errors through PostgREST's
  `response.status = 400` with the standard error body instead of raising, so the attempt and
  wrong-password counters commit (a raised error would roll them back). For the client this is
  identical: `error.message` is the code, `error.details` the detail.
- **Joining.** Codes match case-insensitively and ignore surrounding spaces. A present member who
  calls `join_room` again keeps the seat (no broadcast, no version bump). A player who left and
  comes back keeps the score of the running game. Every join bumps `stateVersion` and sends
  `player_joined`.
- **Host controls.** `update_room_settings.settings` is merged into the current settings (send
  only what changed); `maxPlayers` below the players present is `invalid_settings`. `kick_player`
  sends `state_changed` and `player_left` with the same `stateVersion`. `transfer_host` to
  yourself is a no-op. `close_room` works from LOBBY and GAME_OVER only (`wrong_state`, OQ-31)
  and is idempotent. Every room-mutating RPC that returns a snapshot accepts `expectedVersion`.
- **Presence.** `heartbeat` refreshes `isConnected` (seen within 90 s, BJ-372) and sends nothing itself.
  A host unseen for more than 90 s hands the crown to the longest-present connected player
  (`state_changed`); a player unseen for more than 5 min is marked left (`player_left`,
  reason `timeout`) but keeps their score if they join again. `leave_room` is idempotent, a
  leaving host hands over at once, and the last player out closes the room. These checks run in
  `heartbeat`, `advance_room` and the minute sweep.
- **Profile.** `ensure_profile` is idempotent. `update_profile` changes only the keys sent (all
  checked before anything is written): `nickname` is NFC-normalised, whitespace runs collapse and
  it is trimmed, then it must be 2–16 characters without control or zero-width characters
  (`invalid_nickname`) and pass the profanity filter (`profanity`); `avatar` must be a content
  avatar id (`invalid_avatar`); `settings` are merged into the stored ones (`null` removes a
  key) and unknown keys or wrong types are `invalid_payload` with `"settings.<key>"`. Errors carry
  `{"field": "nickname" | "avatar"}`. Room nicknames are copied at join and are not renamed.
- **Age confirmation (BJ-135, OQ-15).** `chatMode: 'free'` needs the host and every present
  player to have `ageConfirmed`; choosing it otherwise is `invalid_settings` with
  `{"field": "chatMode"}`. A free-text room drops to `phrases` (one `state_changed`, before
  `player_joined`) when an unconfirmed player joins or a member withdraws the confirmation; the
  host may switch back once that player has left.
- **Game loop.** `start_game` → LETTER_REVEAL (`deadlineAt` = now + 3 s, letter drawn with
  `gen_random_bytes`, no repeat until the pool is used up). `advance_room` applies every transition
  that is due (game-core `nextState`; too early = snapshot unchanged, no broadcast):
  LETTER_REVEAL → ANSWERING at its deadline (`round.deadlineAt` = start + preset); ANSWERING →
  COLLECTING at the deadline (`stop_pressed` with `userId: null`, `graceUntil` = deadline + 3 s);
  COLLECTING → VALIDATING at deadline + 3 s (`reviewCategoryIndex` 0, `reviewDeadlineAt` = now +
  review timer, null for "Värden går vidare"); each category screen ends when every eligible
  reviewer pressed Klar, at its deadline, or — without a timer — when the host calls
  `advance_room` (one screen per call); after the last category ROUND_RESULTS for 15 s
  (`deadlineAt`; the host may continue earlier), then the next LETTER_REVEAL or GAME_OVER. Every
  category is reviewed, also one without answers. `room.deadlineAt` is always the deadline of the
  current phase; in COLLECTING it stays the answering deadline (grace = `round.graceUntil`).
- **Entitlements (BJ-260).** Only the RevenueCat webhook writes them: Edge Function
  `revenuecat-webhook` (deployed with `--no-verify-jwt`; secret `REVENUECAT_WEBHOOK_SECRET`, sent
  by RevenueCat as the Authorization header, with or without `Bearer `) → `apply_entitlement_event`
  (service_role only: app users have no EXECUTE privilege, listed in `bj.service_rpcs` so
  `bj.lockdown()` never grants it, BJ-316; the function also answers `not_authenticated` to any
  other role). RevenueCat entitlement identifiers are
  our product ids (`pro`, `all_packs`, `pack_<id>`) and `app_user_id` is the Supabase uid
  (`Purchases.logIn`). Purchases/renewals grant; EXPIRATION, refunds (CANCELLATION with
  `CUSTOMER_SUPPORT`, or of a one-time purchase) revoke; TRANSFER moves the entitlements. Events are
  idempotent by id, an older event never overrides a newer one, and every change is logged
  (`entitlement_log`). `get_entitlements.packs` lists every usable pack (all of them with
  `allPacks`); Pro alone grants no pack.
- **STOPP.** `press_stop` first applies any due transition, so a press after the answering deadline
  finds COLLECTING (timeout, `stoppedBy: null`) and is a no-op like every second press; it returns
  the snapshot without a broadcast. Otherwise only a participant of the current round in ANSWERING
  may press (`wrong_state`, also for another `roundId`); `filledCount` above the round's category
  count is `invalid_payload`; the room's `stopRule` decides (`stop_not_allowed`). Success sets the
  round deadline to now, `graceUntil` = now + 3 s, and sends `state_changed` then `stop_pressed`.
  The claimed `filledCount` is stored for the check in `submit_answers` (OQ-42).
- **Custom categories (BJ-202).** Free hosts may use 1 custom category per room (BJ-467, was 3);
  the 2nd is `custom_category_limit` with `{"field": "categories", "limit": 1}`. Pro (server-side entitlement
  at call time) is unlimited within 3–15 categories. A custom name may not equal any library
  category name of the room language (case-insensitive, `invalid_settings`, OQ-43). After the host
  role moves to a player without Pro or the pack (OQ-19), the room keeps its categories: updates that
  leave `categories` unchanged are accepted, changes to them follow the new host's limits.
- **Answers.** `submit_answers` is accepted from ANSWERING until `round.graceUntil` (after STOPP or
  timeout) or else `round.deadlineAt` + 3 s, plus `room_timing.submitSlackSeconds` (default 1 s,
  BJ-376) while the round is still ANSWERING or COLLECTING (`too_late` after; `wrong_state` before
  the round started, for another room's round or for a player not taking part in it). Each answer may
  be at most 40 code points and there may be no more answers than categories (`invalid_payload`);
  missing trailing answers are empty. Stored per category: the sanitised text (server only), the
  masked `display_text`, the normalised form and `auto_invalid_reason` (`empty`, then `profanity`,
  then `wrong_letter`). The last submission wins (BJ-376): a new `idempotencyKey` replaces the
  earlier answers while the round is open; the same key again (also after the grace) returns
  `{ accepted: true }` with its `receivedAt`; after the grace any other key returns
  `{ accepted: false }` with the kept submission's time. Others' answers are readable (only
  `display_text`, via RLS) from VALIDATING on. When the stopper submits, `rounds.stop_claim_ok`
  records whether the answers meet the STOPP rule (OQ-42; no penalty yet).
- **Saved category sets (BJ-203).** `save_category_set` needs Pro (`pro_required` with
  `{"field": "categorySets"}`), also to update; `list_category_sets` (newest edit first) and
  `delete_category_set` (idempotent) always work, so sets survive a refund (OQ-18). Name: trimmed,
  2–30 characters, no profanity, unique per owner case-insensitively (`invalid_settings` /
  `profanity` with `{"field": "name"}`); categories follow the room rules and come back
  canonical. A new set beyond 50 is `set_limit` `{"limit": 50}`. An `id` that is not the caller's
  set creates a new set with a fresh id (no data leak).
- **Review.** `get_review` works for any round of the room once it is in VALIDATING or done
  (`answers_hidden` before; `wrong_state` for an unknown round; `categoryIndex` outside the round's
  categories is `invalid_payload`). Empty answers and non-submitters are left out. Authors are in
  submission order; groups use game-core grouping (same form, or edit distance 1 from 6 letters),
  built separately for reportable, `profanity` and `wrong_letter` answers, and are ordered by
  their first author. `display` is the first author's masked text; `knownWord` is true when any
  member's form is in `dictionary_entries` for the category's `dict` (never for custom
  categories); profane groups get the opaque key `****#<n>` so the key does not reveal the word.
- **Closed category outcome (BJ-336, OQ-51).** While a category's review screen is open, every
  group's `outcome` is `null`. Once it has closed (the last "Klar", the review timer or the host
  moving on; `state_changed` shows `reviewCategoryIndex` moving past it) and in `DONE`,
  `get_review` returns `{ valid, reports }` as decided by the server. A group is valid only when
  every member's answer is valid; they can differ because a player's own report never counts
  against their own answer. `reports` is the highest member count, and auto-invalid groups have
  `{ valid: false, reports: 0 }`. There is no extra broadcast: the client calls `get_review` again
  for the closed category, which is one request per player per category.
- **Category packs (BJ-205).** The catalogue (`packs`) and pack categories
  (`category_library.pack_id`, ids `<packId>.<slug>`) are seeded from `packages/content`.
  `create_room` / `update_room_settings` with a pack category need the host's `pack_<id>` or
  `all_packs` (`pack_required` with `{"field": "categories.<i>"}`); Pro alone unlocks no pack;
  joining players need nothing.
- **Seasonal sets (BJ-206, OQ-24).** Seasonal categories (`category_library.season_id`) are free
  for every host while the set's window contains today's Europe/Stockholm date (inclusive), and
  always for Pro hosts; otherwise `pro_required` with `{"field": "categories.<i>"}`. The
  `flags.seasonalOverride` flag opens every season. A room keeps seasonal categories it already
  has when the season ends (updates that leave `categories` unchanged are accepted).
- **Report taps (BJ-375).** Since protocol 15 the app sends each tap with `set_report`; the
  reports stored when the category closes count, whether or not the reviewer pressed "Klar".
  `reportedUserIds` of `submit_reviews` is still accepted (older apps).
- **Klar.** `submit_reviews` first applies due transitions (an expired review timer closes the
  screen). A screen already closed, or a finished round, is `too_late` (returned as a committed
  error so the close persists); a later screen, another state or a player not taking part in the
  round is `wrong_state`. The first request per player and category counts: its reports are kept
  only for answers of other players that are not empty or auto-invalid; repeats return the counts
  and change nothing. `review_progress` follows the 10 % milestone rule above; when `doneCount`
  reaches `eligible` (participants still present) the screen closes at once (`state_changed`).
  In "Värden går vidare" mode a guest's `advance_room` is not due (snapshot unchanged, game-core
  `nextState`), so only the host or "all done" moves on.
- **Mute / block (BJ-232).** `set_block` upserts (`mute` ↔ `block`) and `kind: null` removes
  (idempotent); `kind` must be present. Blocking yourself or an unknown user is `invalid_payload`
  with `{"field": "userId"}`. `list_blocks` returns only the caller's rows, newest first. A user
  the host has blocked gets `blocked` from `join_room`; a mute only hides chat (in the app).
- **Results.** When a review screen closes, every answer of that category gets `is_valid` and its
  counted reports (game-core `decideValidity`; eligible = the round's participants still present).
  After the last screen each category is scored (game-core `scoreCategory` over all submitted
  answers, 10 / 5 / 0, 15 for the only valid answer with `soleSurvivorBonus`) and the round points
  are added to `scoreTotal`. `results` in ROUND_RESULTS and GAME_OVER holds one RoundResult, the
  round just played, so the `state_changed` payload stays bounded in 50-player rooms: `players` are
  the present players, best total first (ties in join order) with a shared `rank` (1, 1, 3) and
  `prevRank` (rank before this round, null in round 1) — in GAME_OVER these are the final
  placements; `answers` list submitters in join order with the masked text and `reason` (`empty`,
  `wrong_letter`, `profanity`, `host`, `reported` or null). Non-submitters have no answers and 0
  points.
- **Reports (BJ-231).** `report_player` stores reporter, target, optional `roomId`, `reason`,
  the `snapshot` text (≤ 2000 characters, else `invalid_payload` `{"field": "snapshot"}`) and
  the server time; clients cannot read reports. Reporting yourself or an unknown user is
  `invalid_payload` `{"field": "targetId"}`; an unknown reason `{"field": "reason"}`. The 21st
  report within a sliding 24 h is `rate_limited` `{"action": "report"}`.
- **Rematch.** `rematch` (host, GAME_OVER only; game-core `nextState`) keeps the room, its code,
  settings and present players, deletes the finished game's rounds and answers, resets
  `scoreTotal`, `currentRound` and the used-letter pool, seats waiting players and publishes LOBBY
  (`stateVersion + 1`, one `state_changed`).
- **Auto-mute (BJ-233).** Reports from ≥ 3 distinct reporters about one user within a sliding
  24 h (dismissed reports excluded) set `chat_muted_until = now + 24 h` and move those reports to
  `pending_review`. A running mute is neither extended nor shortened; after it ends, a new wave
  mutes again. `send_chat` answers `chat_muted` while it runs.
- **Late join.** A player who joins outside LOBBY appears in `players` at once but does not take
  part in the running round (`submit_answers`, `press_stop` and `submit_reviews` are
  `wrong_state`; not counted in `eligibleReviewers`). At the next LETTER_REVEAL they are seated
  with 0 points, or with the lowest `scoreTotal` of the players already playing when
  `lateJoinScore` is `'lowest'`; someone who already played in this game and rejoins keeps their
  score. `room_full` applies as in the lobby.
- **Admin (BJ-234).** Not part of the API: the schema `admin` (`open_reports`, `user_history`,
  `ban_user`, `resolve_report`, audit table `actions`) is usable only by `postgres` and
  `service_role` (docs/runbooks/moderation.md, OQ-47). A ban makes `create_room` and `join_room`
  answer `banned` until `banned_until`.
- **Sweep.** pg_cron job `bj-sweep-rooms` runs `call bj.sweep_rooms_job()` every minute. It
  commits after each room and skips a room another transaction holds (`for update skip locked`,
  BJ-409); `bj.sweep_rooms()` does the same in one transaction for tests. For every open
  room it applies presence (timeouts after 5 min, host migration after 90 s, close when empty),
  then every due transition, and closes LOBBY / GAME_OVER rooms idle for 30 min (no state change
  in that time). It sends the same broadcasts as a client-driven `advance_room` and is idempotent.
  The migration enables `pg_cron` when the extension is available (Supabase: Database →
  Extensions) and schedules the job only when the `cron` schema exists.
- **Chat modes (BJ-220).** `chatMode` defaults to `phrases`. `free` also needs the
  `flags.freeTextChat` kill switch on (otherwise `invalid_settings` `{"field": "chatMode"}`);
  switching the flag off drops every open `free` room to `phrases` with one `state_changed`.
  Quick-phrase ids and reaction emoji are the content sets (`app_config.quick_phrases`,
  `reaction_emoji`).
- **Chat and reactions (BJ-221).** Broadcast only (`chat` / `reaction` at the current version),
  never stored. Checks in order: payload (exactly one of `text` / `phraseId`; `text` 1–120
  characters and not only spaces, `{"field": "text"}`; unknown `phraseId` / `emoji` with
  `{"field": …}`), `not_member`, `wrong_state` (ANSWERING or CLOSED), `chat_off`, `chat_muted`
  (chat only: reactions are a fixed set, OQ-49), `phrases_only` (free text unless the room is
  `free`, the `freeTextChat` flag is on and the sender is 13+ confirmed), then the limits:
  1 chat and 1 reaction per 2 s per user (`rate_limited` `{"action": "chat" | "reaction"}`) and
  1 chat-or-reaction event per second per room (`{"action": "room"}`). Rejected calls do not
  count. Profanity in text is masked `****` with the room language's list. `sentAt` is server time.
- **Daily challenge (BJ-212, per country since BJ-361).** One challenge per country and local day
  (`lang` `sv`: Europe/Stockholm, `ro`: Europe/Bucharest; `lang` defaults to `sv`), with a letter
  from that language's default pool and 8 of its library categories with a dictionary and ≥ 3 words on that letter), created by the
  hourly `bj-daily` job or on the first `get_daily`. `submit_daily`: `answers[i]` is the answer
  for category `i` (at most 8, each ≤ 40 code points, else `invalid_payload`
  `{"field": "answers"}`; a malformed date is `{"field": "date"}`). An answer is valid iff its
  normalised form starts with the letter and is in the category's dictionary. Points per valid
  answer from the share of the day's players with the same answer in that category: < 5 % → 10,
  5–20 % (inclusive) → 7, > 20 % → 4. `total`, `rank` (competition ranking: ties share a rank)
  and `players` are live during the day and frozen after it ends. The same `idempotencyKey`
  returns the stored result (also after midnight); another attempt is `already_played`; a date
  other than today is `wrong_day`.
- **Streak (BJ-215).** `streak` in `DailyResult` counts consecutive local days with a daily
  submission in that country; `Stats.dailyStreak` is the caller's best current streak over all
  countries. It stays while the last played day
  is today or yesterday and reads 0 after a missed day. It is stored per user (`daily_streaks`),
  so it survives the 7-day deletion of daily answers, and it is deleted with the account.
- **Daily leaderboard (BJ-214).** `get_daily_leaderboard` ranks the day's players of that country by points
  (frozen after the day ends, live before) with competition ranking (ties share a rank; equal
  points are listed by submission time). `top` has at most 100 rows; `me` is the caller's row even
  outside the top, or `null` if they did not play. `friends` is empty unless the caller has opted
  in (`profiles.settings.friendsLeaderboard: true`; not settable through `update_profile` until
  the next protocol version adds the key, OQ-54). It then holds the caller (if they played) and players who
  also opted in and shared a room with the caller in the last 30 days, each with their global
  rank. A shared room is recorded only while both have opted in, and opting out deletes the
  caller's pairs. Rows carry nickname and avatar only. A date without a challenge gives empty
  lists; a malformed date is `invalid_payload` `{"field": "date"}`.
- **Stats (BJ-270).** Counted once per game when the room enters GAME_OVER, for every participant
  of the game's rounds: games, wins (equal best `score_total` counts for each), rounds taken part
  in, points per round (sum of answer points), best round and letter counts. Kept in
  `player_stats` (not deleted with game content; deleted with the account). `get_my_stats`
  returns `Stats`: `averageRoundPoints` has one decimal and
  `mostUsedLetter` is the most played letter (ties: lowest code point), `null` before any game.
- **Extended stats (BJ-272, FR-131).** Captured in the same once-per-game step, for every
  participant (Pro or not), from the decided (`DONE`) rounds; no broadcast is sent. Reading them
  with `get_extended_stats({})` needs Pro (`pro_required { field: "extendedStats" }`); the
  export (`export_my_data.extendedStats`) has them for everyone.
  - `categories`: per **library** category (custom categories are not tracked), `rounds` = rounds
    the player took part in with that category, `valid` = their answers there that ended valid,
    `rate` = valid / rounds with two decimals. Most rounds first, then the higher rate, then the
    name; at most 50.
  - `rarestAnswers`: the caller's own valid answers in library categories, ordered by
    `seenCount` (how many times any player gave that answer validly in that category, over all
    games, this one included), then the most recent, then the text; at most 10. The server keeps
    the 20 rarest per player; global counts (`answer_frequency`) carry no user id.
  - `headToHead`: per co-player who took part in the same game, `games`, and `wins` / `losses` /
    `draws` by the final `score_total`. Most games first, then the most recent; at most 10;
    players the caller has blocked (`kind: "block"`) are left out. `nickname` and `avatar` are the
    co-player's current ones.
  - Everything with a user id is deleted with the account; the rows stay when the game content is
    deleted after 24 h.
- **Delete my data (BJ-251).** `delete_my_data` first leaves every room the caller is in, the
  same way `leave_room` does (the crown passes on and `player_left` is broadcast). Rooms the
  caller still hosts with nobody else seated are deleted, and the caller's id is removed from
  other rooms' rounds. It then deletes the reports they authored, their rate-limit, idempotency
  and entitlement-log rows, and finally the auth user. The cascade removes the profile, stats,
  streak, saved sets, blocks, entitlements, daily answers, co-player pairs and reports about the
  caller. Afterwards no row in `public`, `admin` or `auth` mentions the id (integration test).
  Count aggregates without user ids stay. The client must sign out and clear local storage.
- **Minimum version (BJ-304).** `app_config.versions` holds `{ minVersion, recommendedVersion }`
  (this is "`min_version`" in RELEASE.md). `get_app_config({ appVersion })` returns them, all
  boolean keys of `app_config.flags`, `updateRequired` (appVersion < minVersion) and
  `updateRecommended` (appVersion < recommendedVersion). Versions are compared numerically per
  part, and a version that is not `x.y.z` is rejected with `invalid_payload { field: "appVersion" }`.
  **The client sends its version as the `x-app-version` HTTP header on every request** (the
  supabase-js `global.headers` option). PostgREST's pre-request hook `bj.pre_request` then fails
  any request below `minVersion` with `update_required { minVersion }`, except
  `/rpc/get_app_config`. A request without the header, or with a malformed one, is let through
  (OQ-56).
- **Feature flags (BJ-331).** `app_config.flags` holds `publicRooms` (default `false`),
  `freeTextChat` (default `false` since BJ-371, owner decision OQ-86), `schoolPacks` (default
  `false`, BJ-371) and `seasonalOverride` (default `false`). The backlog's snake_case
  names map to these camelCase keys. The server reads them only through `bj.flag(name, default)`,
  which falls back to the default for a missing key or a non-boolean value:
  - `freeTextChat` off: free text cannot be chosen, and open rooms drop to phrases (BJ-220).
  - `schoolPacks` off: `skola.*` library categories are refused in new or changed settings with
    `invalid_settings { field: "categories.N" }`, and the app hides the Skola theme (BJ-371).
  - `seasonalOverride` on: every seasonal set is free (BJ-206).
  - `publicRooms` on: the public rooms list and Snabbspel are open (BJ-160).
  - `club` (client only, default `false`, BJ-367): on, the category picker previews the monthly
    Club drops to non-members. Keep it off until Club can be bought (BJ-301). The server does not
    read it: who may use a drop is decided by the entitlements alone.

  Clients get every boolean flag from `get_app_config`. Flags are changed with SQL in the
  dashboard and take effect at once, with no release.

- **Recent rooms (BJ-337).** `room_status({ codes })` checks 1–5 codes without joining. For each
  code it returns `open`, which is true when a room with that code is not `CLOSED`, and
  `playerCount`, the number of seated players (0 when not open). The answer is in request order.
  A code outside the room-code alphabet gives `invalid_payload { field: "codes" }`. The call is
  limited to 20 per hour per user (`limits.roomStatusPerHour`), which gives `rate_limited
{ action: "room_status" }`. The client removes rows that are not open. Joining still goes
  through `join_room`. The server's `protocolVersion` comes from `bj.protocol_version()`, which is
  bumped together with `PROTOCOL_VERSION`.
- **Host override (BJ-184).** `host_override({ roomId, roundId, categoryIndex, userId, valid })`
  only works while the round is `VALIDATING`, only for the host, and only in a room with
  `settings.hostOverride`. `valid` is required: `true` approves, `false` rejects and `null` clears
  the override. Any category of the round may be overridden; a category whose screen has already
  closed is decided again at once, so `get_review`'s `outcome` follows the override.

  The override beats reports but not automatic invalidity (OQ-30). The host's own answer, an
  empty answer and an automatically invalid answer give `invalid_payload { field: "userId" }`
  (OQ-57).

  Errors are checked in this order:
  1. payload: `invalid_payload`
  2. `not_member`
  3. `wrong_state` (unknown round, or the round is not in `VALIDATING`)
  4. `override_disabled`
  5. `not_host`
  6. `invalid_payload` for the category index or the user

  There is no broadcast. `RoundResult` answers carry `hostOverride` (`true`/`false`/`null`), and
  `reason: "host"` marks a rejection ("Värden godkände" / "Värden underkände").

- **Retention (BJ-310).** The daily pg_cron job `bj-retention` (`bj.retention_job()`, 03:17 UTC)
  deletes:
  - closed rooms 24 h after the game ended, with all game content;
  - `daily_answers` older than 7 days;
  - moderation reports after 90 days;
  - co-player pairs after 30 days;
  - rate-limit events, idempotency keys and the stats ledger after 48 h;
  - rows without a foreign key that belong to accounts no longer in `auth.users`.

  See PRIVACY.md for the full list.

- **Free-tier usage (BJ-311).** The daily pg_cron job `bj-usage` (`bj.usage_job()`, 00:23 UTC)
  writes the previous Stockholm day's `usage_daily` row:
  - DB size;
  - realtime messages, each broadcast counted once per seat of the room (CAPACITY.md rule);
  - active users.

  Users are also collected per month in `usage_active_users` for the monthly active users.
  Rooms, games and rounds are counted live. The view `usage_vs_limits` (service role only)
  compares the latest values with `app_config.free_tier` and sets `alert` at ≥ `alertPercent`
  (70). `.github/workflows/usage.yml` runs `scripts/check-usage.mjs` daily and fails (GitHub
  e-mails the owner) on any alert. Both monitoring jobs also fail when the repository secrets
  `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are missing, so an unconfigured job never shows
  green (BJ-404).

- **Weekly health summary (BJ-320).** The view `health_summary` (service role only, counts only)
  returns:
  - open rooms;
  - rooms, games and rounds of the last 7 days;
  - open moderation reports;
  - pg_cron runs and failed runs of the last 7 days (`cron.job_run_details`).

  `.github/workflows/health.yml` runs `scripts/health-summary.mjs` every Monday, which posts the
  summary with `usage_vs_limits` as the run's job summary.

- **Export my data (BJ-252).** `export_my_data({})` returns one object with these keys:
  - `exportedAt`
  - `profile`: the `Profile` plus `chatMutedUntil`, `bannedUntil` and `banReason`
  - `stats`: the `get_my_stats` result
  - `extendedStats`: `ExtendedStats` (BJ-272), also for players without Pro
  - `categorySets`: `CategorySet[]`
  - `entitlements`: `{productId, active, source, expiresAt, updatedAt}[]`
  - `blocks`: `{userId, kind, createdAt}[]`
  - `reportsAuthored`: `{targetId, roomId, reason, snapshot, status, createdAt}[]`
  - `dailyAnswers`: `{date, answers: {text, valid}[], result, submittedAt}[]`. A day's answers
    are included until 7 Stockholm days after that day.
  - `coPlayers`: `{userId, lastPlayedAt}[]`
  - `entitlementLog`: `{productId, eventType, active, expiresAt, createdAt}[]`, the purchase
    history (BJ-317)
  - `activeMonths`: `"YYYY-MM"[]`, the months the caller was counted as an active player for the
    free-tier usage check (BJ-317)
  - `leagues`: `{lang, tier}[]`, the caller's Club league tier per country (BJ-342)
  - `leagueHistory`: `{lang, season, tier, points, rank, outcome}[]`, one row per closed season
  - `privateLeagues`: `{name, code, lang, createdByMe, joinedAt}[]` (BJ-343)
  - `streakShields`: `{lang, date}[]`, the days a Club streak shield covered (BJ-344)
  - `friends`: `{userId, status, requestedByMe, createdAt}[]`, friendships and open requests either
    way (BJ-223)
  - `roomInvites`: `{roomId, fromUserId, toUserId, createdAt}[]`, room invites sent or received
    (BJ-223)
  - `pushToken`: `{token, lang, updatedAt}` or `null` when invite pushes are off (BJ-241)

  Every list is `[]` when there is nothing to export. Reports _about_ the caller are left out
  because they would identify the reporter; a running mute or ban is visible on `profile`.
