import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * What the device knows about the player's daily challenge (FR-100): the last day played
 * (Europe/Stockholm, YYYY-MM-DD) and the current streak. Written by the daily challenge screens
 * after `get_daily` / `submit_daily`; read by the local reminders to skip played days.
 */
export interface DailyStatusState {
  lastPlayedDate: string | null;
  streak: number;
  setStatus: (status: { lastPlayedDate: string | null; streak: number }) => void;
}

export const DAILY_STATUS_STORAGE_KEY = 'bj.dailyStatus.v1';

export const useDailyStatus = create<DailyStatusState>()(
  persist(
    (set) => ({
      lastPlayedDate: null,
      streak: 0,
      setStatus: ({ lastPlayedDate, streak }) => set({ lastPlayedDate, streak }),
    }),
    {
      name: DAILY_STATUS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ lastPlayedDate, streak }) => ({ lastPlayedDate, streak }),
    },
  ),
);
