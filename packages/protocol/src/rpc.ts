import { MAX_CATEGORIES, PRO_MAX_PLAYERS } from '@bokstavsjakt/game-core';
import { z } from 'zod';
import {
  AnswerTextSchema,
  AvatarIdSchema,
  CategoryListSchema,
  CategorySetSchema,
  DailyResultSchema,
  DateSchema,
  EmptySchema,
  ExtendedStatsSchema,
  IdSchema,
  LangSchema,
  UiLanguageSchema,
  LeaderboardRowSchema,
  LetterSchema,
  NicknameSchema,
  NonNegativeIntSchema,
  OkSchema,
  PasswordSchema,
  ProfileSchema,
  ProfileSettingsSchema,
  ReviewGroupSchema,
  RoomCodeSchema,
  RoomSettingsSchema,
  RoomSnapshotSchema,
  StatsSchema,
  TimestampSchema,
} from './shared';

/** Free-text chat limit (FR-082). */
export const MAX_CHAT_LENGTH = 120;
/** Moderation report snapshot limit (FR-091). */
export const MAX_REPORT_SNAPSHOT_LENGTH = 2000;
export const REPORT_REASONS = ['nickname', 'chat', 'answers', 'behaviour', 'other'] as const;

const RoomRef = { roomId: IdSchema };
const RoundRef = { roomId: IdSchema, roundId: IdSchema };
const SemverSchema = z.string().regex(/^\d+\.\d+\.\d+$/u);
const CategoryIndexSchema = NonNegativeIntSchema.max(MAX_CATEGORIES - 1);

const SendChatRequest = z
  .strictObject({
    ...RoomRef,
    text: z.string().min(1).max(MAX_CHAT_LENGTH).optional(),
    phraseId: z.string().min(1).max(64).optional(),
  })
  .refine((p) => (p.text === undefined) !== (p.phraseId === undefined), {
    message: 'exactly one of text and phraseId',
  });

/**
 * Every RPC of docs/API.md §3: `request` validates the payload `p`, `response` the returned JSON.
 * All objects are strict, so unknown keys fail (`invalid_payload`).
 */
/** A private league as its members see it (BJ-343): this week's table, Monday first. */
const PrivateLeagueSchema = z.strictObject({
  id: IdSchema,
  code: z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/u),
  name: z.string().min(2).max(24),
  lang: LangSchema,
  week: DateSchema,
  table: z.array(LeaderboardRowSchema).max(50),
});

/** Another player as the friends list shows them (BJ-223). */
const PersonShape = {
  userId: IdSchema,
  nickname: z.string().nullable(),
  avatar: AvatarIdSchema.nullable(),
};

export const RPC = {
  ensure_profile: { request: EmptySchema, response: ProfileSchema },
  update_profile: {
    request: z.strictObject({
      nickname: NicknameSchema.optional(),
      avatar: AvatarIdSchema.optional(),
      ageConfirmed: z.boolean().optional(),
      showProBadge: z.boolean().optional(),
      settings: ProfileSettingsSchema.optional(),
    }),
    response: ProfileSchema,
  },
  get_app_config: {
    request: z.strictObject({ appVersion: SemverSchema }),
    response: z.strictObject({
      minVersion: SemverSchema,
      recommendedVersion: SemverSchema,
      flags: z.record(z.string(), z.boolean()),
      updateRequired: z.boolean(),
      updateRecommended: z.boolean(),
    }),
  },
  get_entitlements: {
    request: EmptySchema,
    response: z.strictObject({
      pro: z.boolean(),
      packs: z.array(z.string().min(1)),
      allPacks: z.boolean(),
      /** Protocol 9 (BJ-340): the Club subscription and when the paid period ends. */
      club: z.boolean(),
      clubExpiresAt: TimestampSchema.nullable(),
    }),
  },
  create_room: {
    request: z.strictObject({ settings: RoomSettingsSchema, password: PasswordSchema.optional() }),
    response: RoomSnapshotSchema,
  },
  join_room: {
    request: z.strictObject({ code: RoomCodeSchema, password: PasswordSchema.optional() }),
    response: RoomSnapshotSchema,
  },
  leave_room: { request: z.strictObject(RoomRef), response: OkSchema },
  heartbeat: {
    request: z.strictObject(RoomRef),
    response: z.strictObject({ stateVersion: NonNegativeIntSchema, serverNow: TimestampSchema }),
  },
  get_room_snapshot: { request: z.strictObject(RoomRef), response: RoomSnapshotSchema },
  update_room_settings: {
    request: z.strictObject({
      ...RoomRef,
      settings: RoomSettingsSchema,
      password: PasswordSchema.nullable().optional(),
    }),
    response: RoomSnapshotSchema,
  },
  kick_player: {
    request: z.strictObject({ ...RoomRef, userId: IdSchema, ban: z.boolean() }),
    response: RoomSnapshotSchema,
  },
  transfer_host: {
    request: z.strictObject({ ...RoomRef, userId: IdSchema }),
    response: RoomSnapshotSchema,
  },
  close_room: { request: z.strictObject(RoomRef), response: OkSchema },
  start_game: {
    request: z.strictObject({ ...RoomRef, expectedVersion: NonNegativeIntSchema.optional() }),
    response: RoomSnapshotSchema,
  },
  advance_room: {
    request: z.strictObject({ ...RoomRef, expectedVersion: NonNegativeIntSchema.optional() }),
    response: RoomSnapshotSchema,
  },
  press_stop: {
    // BJ-390: STOPP carries the stopper's sheet; the server counts the filled fields itself.
    request: z.strictObject({
      ...RoundRef,
      answers: z.array(AnswerTextSchema).max(MAX_CATEGORIES),
      idempotencyKey: IdSchema,
    }),
    response: RoomSnapshotSchema,
  },
  submit_answers: {
    request: z.strictObject({
      ...RoundRef,
      answers: z.array(AnswerTextSchema).max(MAX_CATEGORIES),
      idempotencyKey: IdSchema,
    }),
    response: z.strictObject({ accepted: z.boolean(), receivedAt: TimestampSchema }),
  },
  get_review: {
    request: z.strictObject({ ...RoundRef, categoryIndex: CategoryIndexSchema }),
    response: z.strictObject({
      categoryIndex: CategoryIndexSchema,
      groups: z.array(ReviewGroupSchema),
    }),
  },
  submit_reviews: {
    request: z.strictObject({
      ...RoundRef,
      categoryIndex: CategoryIndexSchema,
      reportedUserIds: z.array(IdSchema).max(PRO_MAX_PLAYERS - 1),
    }),
    response: z.strictObject({ doneCount: NonNegativeIntSchema, eligible: NonNegativeIntSchema }),
  },
  /** BJ-375: one report tap, stored at once (protocol 15). */
  set_report: {
    request: z.strictObject({
      ...RoundRef,
      categoryIndex: CategoryIndexSchema,
      userId: IdSchema,
      reported: z.boolean(),
    }),
    response: OkSchema,
  },
  host_override: {
    request: z.strictObject({
      ...RoundRef,
      categoryIndex: CategoryIndexSchema,
      userId: IdSchema,
      valid: z.boolean().nullable(),
    }),
    response: OkSchema,
  },
  rematch: { request: z.strictObject(RoomRef), response: RoomSnapshotSchema },
  send_chat: { request: SendChatRequest, response: OkSchema },
  send_reaction: {
    request: z.strictObject({ ...RoomRef, emoji: z.string().min(1).max(16) }),
    response: OkSchema,
  },
  report_player: {
    request: z.strictObject({
      targetId: IdSchema,
      roomId: IdSchema.optional(),
      reason: z.enum(REPORT_REASONS),
      snapshot: z.string().max(MAX_REPORT_SNAPSHOT_LENGTH).optional(),
    }),
    response: OkSchema,
  },
  set_block: {
    request: z.strictObject({ userId: IdSchema, kind: z.enum(['mute', 'block']).nullable() }),
    response: OkSchema,
  },
  list_blocks: {
    request: EmptySchema,
    response: z.strictObject({
      blocks: z.array(
        z.strictObject({
          userId: IdSchema,
          nickname: z.string(),
          kind: z.enum(['mute', 'block']),
        }),
      ),
    }),
  },
  list_category_sets: {
    request: EmptySchema,
    response: z.strictObject({ sets: z.array(CategorySetSchema) }),
  },
  save_category_set: {
    request: z.strictObject({
      id: IdSchema.optional(),
      name: CategorySetSchema.shape.name,
      categories: CategoryListSchema,
    }),
    response: CategorySetSchema,
  },
  delete_category_set: { request: z.strictObject({ id: IdSchema }), response: OkSchema },
  /** Protocol 7 (BJ-361): `lang` picks the country's challenge (default `sv`). */
  get_daily: {
    /** `start: true` records when the player pressed Start (BJ-405, protocol 20). */
    request: z.strictObject({ lang: LangSchema.optional(), start: z.boolean().optional() }),
    response: z.strictObject({
      date: DateSchema,
      letter: LetterSchema,
      categories: CategoryListSchema,
      played: z.boolean(),
      result: DailyResultSchema.optional(),
      /** When today's attempt started, while it is not played (BJ-472). */
      startedAt: TimestampSchema.optional(),
      /** Seconds of that attempt left by the server's clock; 0 once its time ran out (BJ-472). */
      secondsLeft: z.number().int().min(0).optional(),
    }),
  },
  submit_daily: {
    request: z.strictObject({
      date: DateSchema,
      answers: z.array(AnswerTextSchema).max(MAX_CATEGORIES),
      idempotencyKey: IdSchema,
      lang: LangSchema.optional(),
    }),
    response: DailyResultSchema,
  },
  get_daily_leaderboard: {
    request: z.strictObject({ date: DateSchema, lang: LangSchema.optional() }),
    response: z.strictObject({
      top: z.array(LeaderboardRowSchema).max(100),
      me: LeaderboardRowSchema.nullable(),
      friends: z.array(LeaderboardRowSchema),
      /** Protocol 20 (BJ-405): false (and empty) until the day is final. */
      final: z.boolean(),
    }),
  },
  get_my_stats: { request: EmptySchema, response: StatsSchema },
  /** Protocol 4 (BJ-272): Pro extended stats; `pro_required` otherwise. */
  get_extended_stats: { request: EmptySchema, response: ExtendedStatsSchema },
  /** Everything stored about the caller (FR-112); free-form JSON object by design. */
  export_my_data: { request: EmptySchema, response: z.record(z.string(), z.unknown()) },
  delete_my_data: { request: EmptySchema, response: OkSchema },
  /** Protocol 3 (BJ-337): are these recent rooms still open? Read-only, rate limited. */
  room_status: {
    request: z.strictObject({ codes: z.array(RoomCodeSchema).min(1).max(5) }),
    response: z.strictObject({
      rooms: z.array(
        z.strictObject({
          code: RoomCodeSchema,
          open: z.boolean(),
          playerCount: NonNegativeIntSchema,
        }),
      ),
    }),
  },
  /** Protocol 8 (BJ-160): open public rooms with space, fullest first; flag and 13+ only. */
  list_public_rooms: {
    request: z.strictObject({ lang: LangSchema.optional() }),
    response: z.strictObject({
      rooms: z
        .array(
          z.strictObject({
            code: RoomCodeSchema,
            playerCount: NonNegativeIntSchema,
            maxPlayers: NonNegativeIntSchema,
            inGame: z.boolean(),
            rounds: NonNegativeIntSchema,
            categoryCount: NonNegativeIntSchema,
          }),
        )
        .max(20),
    }),
  },
  /** Protocol 8 (BJ-160): Snabbspel joins the fullest open public room or opens one. */
  quick_play: {
    request: z.strictObject({ lang: LangSchema.optional() }),
    response: RoomSnapshotSchema,
  },
  /** Protocol 10 (BJ-342): the caller's Club league this season; `club_required` otherwise. */
  get_league: {
    request: z.strictObject({ lang: LangSchema.optional() }),
    response: z.strictObject({
      season: z.string().regex(/^\d{4}-\d{2}$/u),
      endsAt: TimestampSchema,
      tier: z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond']),
      table: z.array(LeaderboardRowSchema).max(50),
      me: LeaderboardRowSchema,
      promote: NonNegativeIntSchema,
      relegate: NonNegativeIntSchema,
      last: z
        .strictObject({
          season: z.string().regex(/^\d{4}-\d{2}$/u),
          tier: z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond']),
          outcome: z.enum(['promoted', 'stayed', 'relegated']),
        })
        .nullable(),
    }),
  },
  /** Protocol 11 (BJ-343): a Club member's friend or office league with an invite code. */
  create_private_league: {
    request: z.strictObject({ name: z.string().min(1).max(64), lang: LangSchema.optional() }),
    response: PrivateLeagueSchema,
  },
  /** Protocol 11 (BJ-343): anyone joins with the code; idempotent. */
  join_private_league: {
    request: z.strictObject({ code: z.string().min(1).max(12) }),
    response: PrivateLeagueSchema,
  },
  leave_private_league: {
    request: z.strictObject({ leagueId: IdSchema }),
    response: OkSchema,
  },
  /** Protocol 11 (BJ-343): my private leagues with this week's table. */
  get_private_leagues: {
    request: EmptySchema,
    response: z.strictObject({ leagues: z.array(PrivateLeagueSchema).max(10) }),
  },
  /** Protocol 12 (BJ-344): the Club member's own year, 1 Dec – 31 Jan (`wrong_state` otherwise). */
  get_wrapped: {
    request: EmptySchema,
    response: z.strictObject({
      year: z.int().min(2026),
      daysPlayed: NonNegativeIntSchema,
      dailyPoints: NonNegativeIntSchema,
      bestDailyRank: z.int().min(1).nullable(),
      longestStreak: NonNegativeIntSchema,
      shieldsUsed: NonNegativeIntSchema,
      bestLeague: z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond']).nullable(),
      rareAnswers: z
        .array(z.strictObject({ text: z.string(), category: z.string(), letter: LetterSchema }))
        .max(3),
    }),
  },
  /** Protocol 13 (BJ-223): friends, open requests and co-players of the last 30 days. */
  get_friends: {
    request: EmptySchema,
    response: z.strictObject({
      friends: z.array(z.strictObject({ ...PersonShape, since: TimestampSchema })).max(100),
      incoming: z.array(z.strictObject({ ...PersonShape, createdAt: TimestampSchema })).max(100),
      outgoing: z.array(z.strictObject({ ...PersonShape, createdAt: TimestampSchema })).max(100),
      suggestions: z
        .array(z.strictObject({ ...PersonShape, lastPlayedAt: TimestampSchema }))
        .max(20),
    }),
  },
  /** Protocol 13 (BJ-223): only to a recent co-player; a request both ways is accepted at once. */
  send_friend_request: {
    request: z.strictObject({ userId: IdSchema }),
    response: z.strictObject({ status: z.enum(['pending', 'accepted']) }),
  },
  respond_friend_request: {
    request: z.strictObject({ userId: IdSchema, accept: z.boolean() }),
    response: OkSchema,
  },
  /** Protocol 13 (BJ-223): ends a friendship or cancels my own request; idempotent. */
  remove_friend: {
    request: z.strictObject({ userId: IdSchema }),
    response: OkSchema,
  },
  /** Protocol 13 (BJ-223): invite a friend to a room I sit in. */
  invite_friend: {
    request: z.strictObject({ ...RoomRef, userId: IdSchema }),
    response: OkSchema,
  },
  /** Protocol 13 (BJ-223): invites from friends of the last hour to rooms I am not in. */
  get_room_invites: {
    request: EmptySchema,
    response: z.strictObject({
      invites: z.array(
        z.strictObject({
          ...RoomRef,
          code: RoomCodeSchema,
          ...PersonShape,
          createdAt: TimestampSchema,
        }),
      ),
    }),
  },
  dismiss_room_invite: {
    request: z.strictObject({ ...RoomRef, userId: IdSchema }),
    response: OkSchema,
  },
  /** Protocol 14 (BJ-241): opt in to invite pushes with an Expo push token; null opts out. */
  set_push_token: {
    request: z.strictObject({
      token: z
        .string()
        .regex(/^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{1,200}\]$/u)
        .nullable(),
      lang: UiLanguageSchema.optional(),
    }),
    response: OkSchema,
  },
} as const;

export type RpcName = keyof typeof RPC;
export const RPC_NAMES = Object.keys(RPC) as RpcName[];
export type RpcRequest<N extends RpcName> = z.infer<(typeof RPC)[N]['request']>;
export type RpcResponse<N extends RpcName> = z.infer<(typeof RPC)[N]['response']>;
