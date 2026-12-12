import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  CHAT_MODES,
  isAnswerLengthValid,
  isValidCategoryName,
  isValidPassword,
  isValidRoomCode,
  LANGUAGE_CODE_PATTERN,
  LATE_JOIN_SCORES,
  MAX_CATEGORIES,
  MAX_ROUNDS,
  MIN_CATEGORIES,
  MIN_PLAYERS,
  MIN_ROUNDS,
  PRO_MAX_PLAYERS,
  REVIEW_TIMERS,
  ROOM_STATES,
  STOP_RULES,
  type TimePreset,
  TIME_PRESET_KEYS,
} from '@bokstavsjakt/game-core';
import { z } from 'zod';

// ---- Primitives ------------------------------------------------------------------------------

/** Supabase ids (users, rooms, rounds, category sets) are UUIDs. */
export const IdSchema = z.uuid();
/** ISO-8601 timestamp; Postgres `timestamptz` → JSON includes an offset. */
export const TimestampSchema = z.iso.datetime({ offset: true });
/** Calendar day `YYYY-MM-DD` (Europe/Stockholm for the daily challenge). */
export const DateSchema = z.iso.date();
export const NonNegativeIntSchema = z.int().min(0);

/**
 * A game country (docs/API.md `Lang`). Since protocol 22 (BJ-425) the wire format is any two
 * lower-case letters, so a new country changes neither this schema nor its snapshot hash. Whether
 * a code is known is decided by the registry: `isLanguageCode` in game-core on the client (an
 * unknown country is hidden), `public.languages` on the server (an unknown code is refused).
 */
export const LangSchema = z.string().regex(LANGUAGE_CODE_PATTERN);
export const RoomStateSchema = z.enum(ROOM_STATES);
export const TimePresetSchema = z.enum(TIME_PRESET_KEYS as [TimePreset, ...TimePreset[]]);
export const StopRuleSchema = z.enum(STOP_RULES);
export const ReviewTimerSchema = z.literal(REVIEW_TIMERS);
export const ChatModeSchema = z.enum(CHAT_MODES);
export const LateJoinScoreSchema = z.enum(LATE_JOIN_SCORES);

/** A single upper-case letter (one code point); alphabet membership is checked by game-core. */
export const LetterSchema = z
  .string()
  .refine((s) => [...s].length === 1 && s === s.toUpperCase(), 'one upper-case letter');

/** A submitted answer: at most 40 code points (BJ-107). */
export const AnswerTextSchema = z.string().refine(isAnswerLengthValid, 'at most 40 characters');

export const RoomCodeSchema = z.string().refine(isValidRoomCode, 'room code');
export const PasswordSchema = z.string().refine((p) => isValidPassword(p), '4–12 characters');

/** Nickname: 2–16 characters, no surrounding whitespace (FR-002); profanity is checked server-side. */
export const NicknameSchema = z
  .string()
  .refine((s) => s === s.trim() && [...s].length >= 2 && [...s].length <= 16, '2–16 characters');
/**
 * A nickname in a room (BJ-387): the profile nickname (≤ 16) plus a "#2"…"#50" suffix when taken,
 * bounded in code points (an emoji is one code point but two UTF-16 units). Mirrored by the
 * `room_players` check in SQL.
 */
export const ROOM_NICKNAME_MAX = 20;
export const RoomNicknameSchema = z
  .string()
  .min(1)
  .max(ROOM_NICKNAME_MAX * 2)
  .refine((s) => [...s].length <= ROOM_NICKNAME_MAX, `at most ${ROOM_NICKNAME_MAX} characters`);
/** Avatar id from the content set (BJ-131): lower-case slug. */
export const AvatarIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/u);

// ---- Settings (docs/API.md §2) ---------------------------------------------------------------

export const CategorySchema = z.strictObject({
  id: z.string().min(1).max(64).nullable(),
  name: z
    .string()
    .refine(
      isValidCategoryName,
      `${CATEGORY_NAME_MIN_LENGTH}–${CATEGORY_NAME_MAX_LENGTH} characters`,
    ),
  custom: z.boolean(),
  dict: z.string().min(1).max(32).nullable(),
});

export const CategoryListSchema = z.array(CategorySchema).min(MIN_CATEGORIES).max(MAX_CATEGORIES);

export const RoomSettingsSchema = z.strictObject({
  language: LangSchema,
  maxPlayers: z.int().min(MIN_PLAYERS).max(PRO_MAX_PLAYERS),
  rounds: z.int().min(MIN_ROUNDS).max(MAX_ROUNDS),
  timePreset: TimePresetSchema,
  stopRule: StopRuleSchema,
  letters: z.array(LetterSchema).min(1).max(64),
  categories: CategoryListSchema,
  reviewTimer: ReviewTimerSchema,
  hostOverride: z.boolean(),
  chatMode: ChatModeSchema,
  soleSurvivorBonus: z.boolean(),
  lateJoinScore: LateJoinScoreSchema,
});

// ---- Room views ------------------------------------------------------------------------------

export const PlayerViewSchema = z.strictObject({
  userId: IdSchema,
  nickname: RoomNicknameSchema,
  avatar: z.string().min(1).max(32),
  isHost: z.boolean(),
  showProBadge: z.boolean(),
  isConnected: z.boolean(),
  scoreTotal: NonNegativeIntSchema,
  joinedAt: TimestampSchema,
  lastRoundPoints: NonNegativeIntSchema.nullable(),
});

export const RoundViewSchema = z.strictObject({
  id: IdSchema,
  number: z.int().min(1),
  letter: LetterSchema,
  categories: CategoryListSchema,
  startedAt: TimestampSchema.nullable(),
  deadlineAt: TimestampSchema.nullable(),
  stoppedBy: IdSchema.nullable(),
  graceUntil: TimestampSchema.nullable(),
  reviewCategoryIndex: NonNegativeIntSchema.nullable(),
  reviewDeadlineAt: TimestampSchema.nullable(),
  reviewDoneCount: NonNegativeIntSchema,
  eligibleReviewers: NonNegativeIntSchema,
});

export const ResultReasonSchema = z.enum([
  'empty',
  'wrong_letter',
  'reported',
  'profanity',
  'host',
]);

export const RoundResultSchema = z.strictObject({
  roundNumber: z.int().min(1),
  letter: LetterSchema,
  players: z.array(
    z.strictObject({
      userId: IdSchema,
      points: NonNegativeIntSchema,
      total: NonNegativeIntSchema,
      rank: z.int().min(1),
      prevRank: z.int().min(1).nullable(),
    }),
  ),
  categories: z.array(
    z.strictObject({
      index: NonNegativeIntSchema,
      name: z.string(),
      answers: z.array(
        z.strictObject({
          userId: IdSchema,
          text: z.string(),
          valid: z.boolean(),
          points: NonNegativeIntSchema,
          reason: ResultReasonSchema.nullable(),
          reports: NonNegativeIntSchema,
          hostOverride: z.boolean().nullable(),
        }),
      ),
    }),
  ),
});

const RoomInfoSchema = z.strictObject({
  id: IdSchema,
  code: RoomCodeSchema,
  hostId: IdSchema,
  state: RoomStateSchema,
  stateVersion: NonNegativeIntSchema,
  settings: RoomSettingsSchema,
  hasPassword: z.boolean(),
  currentRound: NonNegativeIntSchema,
  totalRounds: z.int().min(MIN_ROUNDS).max(MAX_ROUNDS),
  deadlineAt: TimestampSchema.nullable(),
  hostIsPro: z.boolean(),
  /** Protocol 16 (BJ-383): a public room (Snabbspel). Optional: older servers do not send it. */
  isPublic: z.boolean().optional(),
});

export const RoomSnapshotSchema = z.strictObject({
  protocolVersion: z.int().min(1),
  serverNow: TimestampSchema,
  room: RoomInfoSchema,
  players: z.array(PlayerViewSchema).max(PRO_MAX_PLAYERS),
  round: RoundViewSchema.nullable(),
  me: z.strictObject({
    userId: IdSchema,
    submitted: z.boolean(),
    reviewDoneForCurrent: z.boolean(),
    isHost: z.boolean(),
  }),
  results: z.array(RoundResultSchema).nullable(),
});

export const ReviewGroupSchema = z.strictObject({
  key: z.string(),
  display: z.string(),
  userIds: z.array(IdSchema).min(1),
  knownWord: z.boolean(),
  autoInvalid: z.enum(['wrong_letter', 'profanity']).nullable(),
  // Added in protocol 2 (BJ-336): the decided outcome once the category's screen has closed,
  // null while it is open. valid = every member valid; reports = the highest member count.
  outcome: z.strictObject({ valid: z.boolean(), reports: NonNegativeIntSchema }).nullable(),
});

// ---- Profile, sets, daily, stats (docs/API.md §2, added in BJ-113) ----------------------------

/**
 * An app language (protocol 22: the same open format as `Lang`). The server knows its list in
 * `public.ui_languages`; a client ignores a stored language it has no text for.
 */
export const UiLanguageSchema = z.string().regex(LANGUAGE_CODE_PATTERN);

export const ProfileSettingsSchema = z.strictObject({
  uiLanguage: UiLanguageSchema.optional(),
  /** Protocol 6 (BJ-354): the game country (room language, daily, seasons); OQ-70. */
  gameLanguage: LangSchema.optional(),
  /** Protocol 6 (BJ-349): opt in to the daily friends leaderboard (default off). */
  friendsLeaderboard: z.boolean().optional(),
  sound: z.boolean().optional(),
  music: z.boolean().optional(),
  haptics: z.boolean().optional(),
  analyticsConsent: z.boolean().optional(),
  chatDefault: ChatModeSchema.optional(),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/u)
    .nullable()
    .optional(),
});

export const ProfileSchema = z.strictObject({
  userId: IdSchema,
  nickname: NicknameSchema.nullable(),
  avatar: AvatarIdSchema.nullable(),
  ageConfirmed: z.boolean(),
  showProBadge: z.boolean(),
  settings: ProfileSettingsSchema,
  createdAt: TimestampSchema,
});

export const CategorySetSchema = z.strictObject({
  id: IdSchema,
  name: z
    .string()
    .refine(
      isValidCategoryName,
      `${CATEGORY_NAME_MIN_LENGTH}–${CATEGORY_NAME_MAX_LENGTH} characters`,
    ),
  categories: CategoryListSchema,
  updatedAt: TimestampSchema,
});

export const DailyResultSchema = z.strictObject({
  date: DateSchema,
  letter: LetterSchema,
  /** The caller's own answers with their rarity points (10 / 7 / 4 / 0, FR-071; 0 until final). */
  answers: z.array(
    z.strictObject({
      text: z.string(),
      valid: z.boolean(),
      points: NonNegativeIntSchema,
    }),
  ),
  total: NonNegativeIntSchema,
  rank: z.int().min(1).nullable(),
  players: NonNegativeIntSchema,
  streak: NonNegativeIntSchema,
  /**
   * Protocol 20 (BJ-405): false until the day is final; points, total and rank are then 0 / 0 /
   * null so nobody learns which answers are rare during the day.
   */
  final: z.boolean(),
});

export const LeaderboardRowSchema = z.strictObject({
  rank: z.int().min(1),
  userId: IdSchema,
  nickname: z.string(),
  avatar: z.string(),
  points: NonNegativeIntSchema,
});

export const StatsSchema = z.strictObject({
  gamesPlayed: NonNegativeIntSchema,
  wins: NonNegativeIntSchema,
  averageRoundPoints: z.number().min(0),
  bestRound: NonNegativeIntSchema,
  mostUsedLetter: LetterSchema.nullable(),
  dailyStreak: NonNegativeIntSchema,
  /** Protocol 12 (BJ-344): Club streak shields left this month; null without Club. */
  shieldsLeft: z.int().min(0).max(2).nullable().optional(),
});

/** Protocol 4 (BJ-272, FR-131): Pro extended stats, `get_extended_stats`. */
export const ExtendedStatsSchema = z.strictObject({
  /** Library categories, most played first (at most 50). `rate` = valid / rounds, 2 decimals. */
  categories: z
    .array(
      z.strictObject({
        categoryId: z.string(),
        name: z.string(),
        rounds: z.int().min(1),
        valid: NonNegativeIntSchema,
        rate: z.number().min(0).max(1),
      }),
    )
    .max(50),
  /** The caller's own valid answers that the fewest players gave (at most 10). */
  rarestAnswers: z
    .array(
      z.strictObject({
        text: z.string(),
        categoryId: z.string(),
        category: z.string(),
        letter: LetterSchema,
        seenCount: z.int().min(1),
      }),
    )
    .max(10),
  /** Co-players, most games together first (at most 10); blocked players are left out. */
  headToHead: z
    .array(
      z.strictObject({
        userId: IdSchema,
        nickname: z.string(),
        avatar: z.string(),
        games: z.int().min(1),
        wins: NonNegativeIntSchema,
        losses: NonNegativeIntSchema,
        draws: NonNegativeIntSchema,
      }),
    )
    .max(10),
});

export const OkSchema = z.strictObject({ ok: z.literal(true) });
export const EmptySchema = z.strictObject({});
