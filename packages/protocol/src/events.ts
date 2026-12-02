import { z } from 'zod';
import { MAX_CHAT_LENGTH } from './rpc';
import {
  IdSchema,
  NonNegativeIntSchema,
  PlayerViewSchema,
  RoomSnapshotSchema,
  TimestampSchema,
} from './shared';

/** Realtime event payloads (docs/API.md §4). */
export const EVENT_PAYLOADS = {
  state_changed: RoomSnapshotSchema.omit({ me: true }),
  player_joined: PlayerViewSchema,
  player_left: z.strictObject({
    userId: IdSchema,
    reason: z.enum(['left', 'kicked', 'timeout']),
  }),
  stop_pressed: z.strictObject({
    userId: IdSchema.nullable(),
    nickname: z.string().nullable(),
    graceUntil: TimestampSchema,
  }),
  review_progress: z.strictObject({
    categoryIndex: NonNegativeIntSchema,
    doneCount: NonNegativeIntSchema,
    eligible: NonNegativeIntSchema,
  }),
  chat: z.strictObject({
    userId: IdSchema,
    text: z.string().min(1).max(MAX_CHAT_LENGTH).nullable(),
    phraseId: z.string().min(1).max(64).nullable(),
    sentAt: TimestampSchema,
  }),
  reaction: z.strictObject({ userId: IdSchema, emoji: z.string().min(1).max(16) }),
} as const;

export type EventType = keyof typeof EVENT_PAYLOADS;
export const EVENT_TYPES = Object.keys(EVENT_PAYLOADS) as EventType[];

const envelope = <T extends EventType>(type: T) =>
  z.strictObject({
    type: z.literal(type),
    roomId: IdSchema,
    stateVersion: NonNegativeIntSchema,
    payload: EVENT_PAYLOADS[type],
  });

/** Every Broadcast message: `{ type, roomId, stateVersion, payload }`, discriminated by `type`. */
export const RealtimeEventSchema = z.discriminatedUnion('type', [
  envelope('state_changed'),
  envelope('player_joined'),
  envelope('player_left'),
  envelope('stop_pressed'),
  envelope('review_progress'),
  envelope('chat'),
  envelope('reaction'),
]);

export type RealtimeEvent = z.infer<typeof RealtimeEventSchema>;
export type EventPayload<T extends EventType> = z.infer<(typeof EVENT_PAYLOADS)[T]>;
