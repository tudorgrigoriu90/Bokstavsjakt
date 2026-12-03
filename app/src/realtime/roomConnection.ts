import { RealtimeEventSchema, type RealtimeEvent, type RoomSnapshot } from '@bokstavsjakt/protocol';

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
  schedule?: (fn: () => void, ms: number) => () => void;
  delay?: (attempt: number) => number;
}

export interface RoomConnection {
  /** Fetches a fresh snapshot (e.g. after the app returns to the foreground). */
  resync: () => void;
  close: () => void;
}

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
 * with exponential backoff + jitter (1 s → 30 s). It never sends anything on a timer.
 */
export function connectRoom(deps: RoomConnectionDeps): RoomConnection {
  const schedule = deps.schedule ?? defaultSchedule;
  const delay = deps.delay ?? ((attempt: number) => backoffDelay(attempt));
  let channel: RoomChannel | null = null;
  let generation = 0;
  let attempt = 0;
  let closed = false;
  let cancelTimer: (() => void) | null = null;
  let fetching = false;
  let fetchAgain = false;

  function stop(status: ConnectionStatus, error?: ApiErrorCode) {
    closed = true;
    cancelTimer?.();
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

  function open() {
    const gen = ++generation;
    const ch = deps.openChannel(`room:${deps.roomId}`);
    channel = ch;
    ch.subscribe(
      (data) => {
        if (gen !== generation || closed) return;
        const parsed = RealtimeEventSchema.safeParse(data);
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

  return {
    resync: () => void fetchSnapshot(),
    close: () => {
      if (!closed) {
        closed = true;
        cancelTimer?.();
        channel?.close();
        channel = null;
      }
    },
  };
}
