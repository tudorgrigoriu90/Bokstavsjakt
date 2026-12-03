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
}

const now = () => Date.now();

export const useRoom = create<RoomStoreState>()((set, get) => ({
  data: null,
  status: 'idle',
  error: null,
  receiveSnapshot: (snapshot) => {
    const { data } = get();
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
  leave: () => set({ data: null, status: 'idle', error: null }),
}));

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
    onSnapshot: store.receiveSnapshot,
    onEvent: store.receiveEvent,
    onStatus: store.setStatus,
    ...overrides,
  });
}

/**
 * Screen hook for the room route: keeps the channel open while mounted and resyncs when the app
 * returns to the foreground (missed messages while backgrounded).
 */
export function useRoomConnection(
  roomId: string | null,
  overrides?: Partial<RoomConnectionDeps>,
): void {
  useEffect(() => {
    if (!roomId) return;
    const connection = openRoomConnection(roomId, overrides);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') connection.resync();
    });
    return () => {
      sub.remove();
      connection.close();
    };
    // `overrides` is test-only and stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);
}
