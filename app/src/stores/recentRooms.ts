import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useRoom } from './room';

/** FR-012: the last rooms I was in, for "Senaste rum" on Home. */
export const RECENT_MAX = 5;
/** `room_status` allows 20 calls per hour; one check every 5 minutes stays well below. */
export const RECENT_CHECK_MS = 5 * 60_000;

export interface RecentRoom {
  code: string;
  hostName: string;
  /** When I was last in it (ms). */
  at: number;
}

export interface RecentRoomsState {
  rooms: RecentRoom[];
  /** Codes the last `room_status` call found open (null = not checked in this run). */
  open: string[] | null;
  checkedAt: number | null;
  record: (room: RecentRoom) => void;
  /** Stores a `room_status` answer: closed rooms are removed for good (AC2). */
  applyStatus: (open: string[], closed: string[], at: number) => void;
  /** Drops a room I saw close (BJ-373). */
  forget: (code: string) => void;
}

export const RECENT_ROOMS_STORAGE_KEY = 'bj.recentRooms.v1';

export const useRecentRooms = create<RecentRoomsState>()(
  persist(
    (set, get) => ({
      rooms: [],
      open: null,
      checkedAt: null,
      record: (room) =>
        set({
          rooms: [room, ...get().rooms.filter((r) => r.code !== room.code)].slice(0, RECENT_MAX),
        }),
      applyStatus: (open, closed, at) =>
        set({
          rooms: get().rooms.filter((r) => !closed.includes(r.code)),
          open,
          checkedAt: at,
        }),
      forget: (code) => set({ rooms: get().rooms.filter((r) => r.code !== code) }),
    }),
    {
      name: RECENT_ROOMS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ rooms }) => ({ rooms }),
    },
  ),
);

/** Root-layout effect: every room I enter becomes the newest recent room. */
export function startRecentRoomsSync(now: () => number = Date.now): () => void {
  let last: string | null = null;
  return useRoom.subscribe((s) => {
    const snap = s.data?.snapshot;
    if (!snap || snap.room.code === last) return;
    last = snap.room.code;
    const host = snap.players.find((p) => p.userId === snap.room.hostId);
    useRecentRooms.getState().record({
      code: snap.room.code,
      hostName: host?.nickname ?? '',
      at: now(),
    });
  });
}
