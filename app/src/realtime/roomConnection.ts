import {
  RealtimeEventSchema,
  safeParseTolerant,
  type RealtimeEvent,
  type RoomSnapshot,
} from '@bokstavsjakt/protocol';

import { toApiError, type ApiErrorCode } from '../api/errors';
import { backoffDelay } from '../lib/backoff';

/** Channel status as reported by supabase-js `channel.subscribe`. */
export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

/** The part of a Broadcast channel the client needs; injectable for tests. */
export interface RoomChannel {
  subscribe: (
    onMessage: (data: unknown) => void,
    onStatus: (status: ChannelStatus) => void,
  ) => void;
  close: () => void;
}

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'gone';

export interface RoomConnectionDeps {
  roomId: string;
  openChannel: (topic: string) => RoomChannel;
  fetchSnapshot: (roomId: string) => Promise<RoomSnapshot>;
  onSnapshot: (snapshot: RoomSnapshot) => void;
  /** Applies a validated event; returns true when a version gap needs a fresh snapshot. */
  onEvent: (event: RealtimeEvent) => boolean;
  onStatus: (status: ConnectionStatus, error?: ApiErrorCode) => void;
  /** Called for every message that fails the protocol schema (dropped, NFR-SEC-9). */
  onInvalid?: (data: unknown) => void;
  /**
   * The `heartbeat` RPC (docs/API.md §3). Required: the server drops a player it has not heard
   * from for 5 min and moves the host role after 30 s, so a client that never beats loses its room.
   */
  heartbeat: (roomId: string) => Promise<{ stateVersion: number }>;
  /** The version of this room the client holds, or null before its first snapshot. */
  knownVersion: () => number | null;
  heartbeatMs?: number;
  schedule?: (fn: () => void, ms: number) => () => void;
  delay?: (attempt: number) => number;
}

export interface RoomConnection {
  /** Fetches a fresh snapshot (e.g. after a room RPC failed in a way that hints at a gap). */
  resync: () => void;
  /** The app left the foreground: stop beating, so the server sees the player as away. */
  pause: () => void;
  /** The app is back: beat at once and fetch a fresh snapshot (missed messages). */
  resume: () => void;
  close: () => void;
}

/** How often the client tells the server it is still in the room (docs/API.md §3). */
export const HEARTBEAT_MS = 10_000;

/** Errors that mean the room is over for this player: stop instead of retrying. */
const FATAL: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'not_member',
  'room_not_found',
  'room_closed',
  'kicked',
  'banned',
  'not_authenticated',
]);

const defaultSchedule = (fn: () => void, ms: number) => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
};

/**
 * Keeps one room in sync over the private Broadcast channel `room:<id>` (docs/API.md §4,
 * NFR-REL-2): every message is parsed with the protocol schema (invalid ones are dropped), a
 * version gap or a (re)subscribe fetches `get_room_snapshot`, and a dropped channel reconnects
 * with exponential backoff + jitter (1 s → 30 s).
 *
 * Presence (BJ-363): while the connection is open and not paused it calls `heartbeat` at once and
 * then every 10 s. The beat is an HTTP call, independent of the channel, so a flapping socket does
 * not cost the player their seat. Its answer carries the room version: a newer one than we hold
 * means a broadcast was missed and triggers a snapshot. Nothing else is sent on a timer.
 */
export function connectRoom(deps: RoomConnectionDeps): RoomConnection {
  const schedule = deps.schedule ?? defaultSchedule;
  const delay = deps.delay ?? ((attempt: number) => backoffDelay(attempt));
  const heartbeatMs = deps.heartbeatMs ?? HEARTBEAT_MS;
  let channel: RoomChannel | null = null;
  let generation = 0;
  let attempt = 0;
  let closed = false;
  let cancelTimer: (() => void) | null = null;
  let fetching = false;
  let fetchAgain = false;
  let cancelBeat: (() => void) | null = null;
  let beating = false;
  let paused = false;

  function stop(status: ConnectionStatus, error?: ApiErrorCode) {
    closed = true;
    cancelTimer?.();
    cancelBeat?.();
    channel?.close();
    channel = null;
    deps.onStatus(status, error);
  }

  function retryLater(fn: () => void) {
    attempt += 1;
    cancelTimer?.();
    cancelTimer = schedule(() => {
      cancelTimer = null;
      if (!closed) fn();
    }, delay(attempt));
  }

  function reconnect() {
    if (closed) return;
    channel?.close();
    channel = null;
    generation += 1;
    deps.onStatus('reconnecting');
    retryLater(open);
  }

  async function fetchSnapshot(): Promise<void> {
    if (closed) return;
    if (fetching) {
      fetchAgain = true;
      return;
    }
    fetching = true;
    try {
      const snapshot = await deps.fetchSnapshot(deps.roomId);
      if (closed) return;
      deps.onSnapshot(snapshot);
      attempt = 0;
      deps.onStatus('live');
    } catch (err) {
      const code = toApiError(err).code;
      if (FATAL.has(code)) {
        stop('gone', code);
        return;
      }
      deps.onStatus('reconnecting');
      retryLater(() => void fetchSnapshot());
    } finally {
      fetching = false;
      if (fetchAgain && !closed) {
        fetchAgain = false;
        void fetchSnapshot();
      }
    }
  }

  async function beat(): Promise<void> {
    if (closed || paused || beating) return;
    cancelBeat?.();
    cancelBeat = null;
    beating = true;
    try {
      const { stateVersion } = await deps.heartbeat(deps.roomId);
      if (closed) return;
      const known = deps.knownVersion();
      if (known !== null && stateVersion > known) void fetchSnapshot();
    } catch (err) {
      const code = toApiError(err).code;
      if (FATAL.has(code) && !closed) stop('gone', code);
      // Anything else (offline, rate limit): the next beat is the retry.
    } finally {
      beating = false;
      if (!closed && !paused) {
        cancelBeat = schedule(() => {
          cancelBeat = null;
          void beat();
        }, heartbeatMs);
      }
    }
  }

  function open() {
    const gen = ++generation;
    const ch = deps.openChannel(`room:${deps.roomId}`);
    channel = ch;
    ch.subscribe(
      (data) => {
        if (gen !== generation || closed) return;
        const parsed = safeParseTolerant(RealtimeEventSchema, data);
        if (!parsed.success) {
          deps.onInvalid?.(data);
          return;
        }
        if (deps.onEvent(parsed.data)) void fetchSnapshot();
      },
      (status) => {
        if (gen !== generation || closed) return;
        if (status === 'SUBSCRIBED') void fetchSnapshot();
        else reconnect();
      },
    );
  }

  deps.onStatus('connecting');
  open();
  void beat();

  return {
    resync: () => void fetchSnapshot(),
    pause: () => {
      paused = true;
      cancelBeat?.();
      cancelBeat = null;
    },
    resume: () => {
      if (closed) return;
      paused = false;
      void beat();
      void fetchSnapshot();
    },
    close: () => {
      if (!closed) {
        closed = true;
        cancelTimer?.();
        cancelBeat?.();
        channel?.close();
        channel = null;
      }
    },
  };
}
