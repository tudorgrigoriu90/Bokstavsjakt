/**
 * Room fixtures for realtime tests, built from the protocol package's JSON test vectors so the
 * app tests stay in step with the contract.
 */
import {
  RoomSnapshotSchema,
  type EventPayload,
  type EventType,
  type RealtimeEvent,
  type RoomSnapshot,
} from '@bokstavsjakt/protocol';

import fixture from '../../packages/protocol/fixtures/rpc/get_room_snapshot.json';

export const BASE_SNAPSHOT: RoomSnapshot = RoomSnapshotSchema.parse(fixture.response.valid[0]);
export const ROOM_ID = BASE_SNAPSHOT.room.id;
export const ME = BASE_SNAPSHOT.me.userId;
export const OTHER = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';
export const NEWCOMER = '9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f';

type DeepPartialSnapshot = Partial<Omit<RoomSnapshot, 'room' | 'me'>> & {
  room?: Partial<RoomSnapshot['room']>;
  me?: Partial<RoomSnapshot['me']>;
};

export function testSnapshot(over: DeepPartialSnapshot = {}): RoomSnapshot {
  return {
    ...BASE_SNAPSHOT,
    ...over,
    room: { ...BASE_SNAPSHOT.room, ...over.room },
    me: { ...BASE_SNAPSHOT.me, ...over.me },
  };
}

export function roomEvent<T extends EventType>(
  type: T,
  stateVersion: number,
  payload: EventPayload<T>,
  roomId = ROOM_ID,
): RealtimeEvent {
  return { type, roomId, stateVersion, payload } as RealtimeEvent;
}

/** The public part of a snapshot, as `state_changed` carries it. */
export function publicSnapshot(s: RoomSnapshot): Omit<RoomSnapshot, 'me'> {
  const { me: _me, ...rest } = s;
  return rest;
}

export function testPlayer(userId: string, nickname = 'Nykomling') {
  const base = BASE_SNAPSHOT.players[1] ?? BASE_SNAPSHOT.players[0];
  if (!base) throw new Error('fixture has no players');
  return { ...base, userId, nickname, isHost: false };
}

/** A snapshot of the fixture room in `state` (round, deadlines and results as given). */
export function stateSnapshot(
  state: RoomSnapshot['room']['state'],
  over: Omit<DeepPartialSnapshot, 'round'> & {
    round?: Partial<NonNullable<RoomSnapshot['round']>> | null;
  } = {},
): RoomSnapshot {
  const baseRound = BASE_SNAPSHOT.round;
  if (!baseRound) throw new Error('fixture has no round');
  const { round, ...rest } = over;
  return testSnapshot({
    ...rest,
    room: { state, ...over.room },
    round: round === null ? null : { ...baseRound, ...round },
  });
}

export interface FakeRoomChannel {
  /** Delivers a Broadcast envelope as the server would. */
  emit: (event: RealtimeEvent) => void;
  status: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED') => void;
}

/**
 * Gives a fake Supabase client (from `fakeSupabase`) a Broadcast channel, so screens that call
 * `useRoomConnection` run unchanged in tests.
 */
export function installRoomChannel(client: object): FakeRoomChannel {
  let onMessage: (m: { payload?: unknown }) => void = () => undefined;
  let onStatus: (s: string) => void = () => undefined;
  interface Chain {
    on: (_k: string, _f: object, fn: (m: { payload?: unknown }) => void) => Chain;
    subscribe: (fn: (s: string) => void) => Chain;
  }
  const channel: Chain = {
    on: (_k, _f, fn) => {
      onMessage = fn;
      return channel;
    },
    subscribe: (fn) => {
      onStatus = fn;
      return channel;
    },
  };
  Object.assign(client, { channel: () => channel, removeChannel: async () => 'ok' });
  return { emit: (event) => onMessage({ payload: event }), status: (s) => onStatus(s) };
}
