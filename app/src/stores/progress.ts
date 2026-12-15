import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useDailyStatus } from './dailyStatus';
import { useRecentRooms } from './recentRooms';
import { useSolo } from './solo';

/**
 * How far a player has come on this device (BJ-481): the number of finished games (solo, daily,
 * pass-and-play, rooms) and which one-time tips were shown. Device-local, like the solo best.
 */
export interface ProgressState {
  gamesFinished: number;
  /** The List / Cards tip after the first game (BJ-483). */
  layoutTipShown: boolean;
  finishGame: () => void;
  markLayoutTip: () => void;
}

export const PROGRESS_STORAGE_KEY = 'bj.progress.v1';

export const PROGRESS_DEFAULTS = { gamesFinished: 0, layoutTipShown: false };

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...PROGRESS_DEFAULTS,
      finishGame: () => set({ gamesFinished: get().gamesFinished + 1 }),
      markLayoutTip: () => set({ layoutTipShown: true }),
    }),
    {
      name: PROGRESS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ gamesFinished, layoutTipShown }) => ({ gamesFinished, layoutTipShown }),
    },
  ),
);

/**
 * A player who has not finished a game here yet. Players from before BJ-481 have no count, so a
 * daily result, a solo best or a recent room also counts as "has played".
 */
export function useIsNewPlayer(): boolean {
  const finished = useProgress((s) => s.gamesFinished);
  const best = useSolo((s) => s.best);
  const rooms = useRecentRooms((s) => s.rooms.length);
  const daily = useDailyStatus((s) =>
    Object.values(s.byLang).some((d) => (d?.lastPlayedDate ?? null) !== null),
  );
  return finished === 0 && best === 0 && rooms === 0 && !daily;
}
