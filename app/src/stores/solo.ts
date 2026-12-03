import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { defaultSoloCategoryIds, SOLO_DEFAULT_SECONDS } from '../solo/solo';

/** Solo practice preferences and the personal best (device-local, FR-074). */
export interface SoloState {
  categoryIds: string[];
  seconds: number;
  best: number;
  setCategoryIds: (ids: string[]) => void;
  setSeconds: (seconds: number) => void;
  /** Records a finished round; returns true when it is a new best. */
  recordScore: (points: number) => boolean;
}

export const SOLO_STORAGE_KEY = 'bj.solo.v1';

export const SOLO_DEFAULTS = {
  categoryIds: defaultSoloCategoryIds(),
  seconds: SOLO_DEFAULT_SECONDS,
  best: 0,
};

export const useSolo = create<SoloState>()(
  persist(
    (set, get) => ({
      ...SOLO_DEFAULTS,
      setCategoryIds: (categoryIds) => set({ categoryIds }),
      setSeconds: (seconds) => set({ seconds }),
      recordScore: (points) => {
        if (points <= get().best) return false;
        set({ best: points });
        return true;
      },
    }),
    {
      name: SOLO_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ categoryIds, seconds, best }) => ({ categoryIds, seconds, best }),
    },
  ),
);
