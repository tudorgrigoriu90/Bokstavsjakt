import type { RealtimeEvent, RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import type { ApiErrorCode } from '../api/errors';
import { callRpc } from '../api/rpc';
import { getSupabase } from '../api/supabase';
import {
  connectRoom,
  type ConnectionStatus,
  type RoomConnection,
  type RoomConnectionDeps,
} from '../realtime/roomConnection';
import { applyEvent, applySnapshot, initRoom, type RoomData } from '../realtime/roomReducer';
import { supabaseRoomChannel } from '../realtime/supabaseChannel';

/**
 * The room the player is in (BJ-159 AC5). All transitions go through the pure reducers in
 * `realtime/roomReducer.ts`; this store only holds the result and the connection status.
 * Not persisted: a restart rejoins via `get_room_snapshot`.
 */
export interface RoomStoreState {
  data: RoomData | null;
  status: ConnectionStatus | 'idle';
  error: ApiErrorCode | null;
  /** A snapshot from create_room / join_room / any room RPC response. */
  receiveSnapshot: (snapshot: RoomSnapshot) => void;
  /** Applies a validated Broadcast event; true when a fresh snapshot is needed. */
  receiveEvent: (event: RealtimeEvent) => boolean;
  setStatus: (status: ConnectionStatus, error?: ApiErrorCode) => void;
  leave: () => void;
  /**
   * The room route that is open (BJ-397). While set, snapshots of any other room are dropped; a
   * different room starts from an empty store. Routes of the same room count as holders.
   */
  roomId: string | null;
  holders: number;
  enter: (roomId: string) => void;
  /** The route of `roomId` closed: the last holder resets the store. */
  exit: (roomId: string) => void;
}

const now = () => Date.now();

const EMPTY = { data: null, status: 'idle', error: null, roomId: null, holders: 0 } as const;

export const useRoom = create<RoomStoreState>()((set, get) => ({
  ...EMPTY,
  receiveSnapshot: (snapshot) => {
    const { data, roomId } = get();
    if (roomId && snapshot.room.id !== roomId) return;
    set({ data: data ? applySnapshot(data, snapshot, now()) : initRoom(snapshot, now()) });
  },
  receiveEvent: (event) => {
    const { data } = get();
    if (!data) return false;
    const result = applyEvent(data, event, now());
    if (result.data !== data) set({ data: result.data });
    return result.resync;
  },
  setStatus: (status, error) => set({ status, error: error ?? null }),
  leave: () => set(EMPTY),
  enter: (roomId) => {
    const s = get();
    if (s.roomId === roomId) {
      set({ holders: s.holders + 1 });
      return;
    }
    const keep = s.data?.snapshot.room.id === roomId;
    set({ ...(keep ? {} : EMPTY), roomId, holders: 1 });
  },
  exit: (roomId) => {
    const s = get();
    if (s.roomId !== roomId) return;
    if (s.holders > 1) set({ holders: s.holders - 1 });
    else set(EMPTY);
  },
}));

/** Callbacks of a connection apply only while its room is the open one (or none is). */
const forRoom =
  <A extends unknown[], R>(roomId: string, fn: (...args: A) => R, otherwise: R) =>
  (...args: A): R => {
    const open = useRoom.getState().roomId;
    return open === null || open === roomId ? fn(...args) : otherwise;
  };

/** Connects the store to `room:<roomId>`; dependencies are injectable for tests. */
export function openRoomConnection(
  roomId: string,
  overrides: Partial<RoomConnectionDeps> = {},
): RoomConnection {
  const store = useRoom.getState();
  return connectRoom({
    roomId,
    openChannel: overrides.openChannel ?? supabaseRoomChannel(getSupabase()),
    fetchSnapshot: (id) => callRpc('get_room_snapshot', { roomId: id }),
    heartbeat: (id) => callRpc('heartbeat', { roomId: id }),
    knownVersion: () => {
      const room = useRoom.getState().data?.snapshot.room;
      return room?.id === roomId ? room.stateVersion : null;
    },
    onSnapshot: forRoom(roomId, store.receiveSnapshot, undefined),
    onEvent: forRoom(roomId, store.receiveEvent, false),
    onStatus: forRoom(roomId, store.setStatus, undefined),
    ...overrides,
  });
}

/**
 * Screen hook for the room route: keeps the channel open and the heartbeat going while mounted.
 * In the background the beat stops (the server then shows the player as away and, after 5 min,
 * as gone); back in the foreground it beats at once and resyncs (missed messages).
 */
export function useRoomConnection(
  roomId: string | null,
  overrides?: Partial<RoomConnectionDeps>,
): void {
  useEffect(() => {
    if (!roomId) return;
    useRoom.getState().enter(roomId);
    const connection = openRoomConnection(roomId, overrides);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') connection.resume();
      else connection.pause();
    });
    return () => {
      sub.remove();
      connection.close();
      useRoom.getState().exit(roomId);
    };
    // `overrides` is test-only and stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);
}
