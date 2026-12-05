import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { MyStats } from '../api/stats';

/**
 * The last `get_my_stats` answer, shown offline with "Senast uppdaterad" (docs/design/16). It is
 * only a copy of the server's numbers: the app never computes stats from local history (BJ-271).
 */
export interface StatsCacheState {
  stats: MyStats | null;
  /** When `stats` was fetched (ms). */
  fetchedAt: number | null;
  save: (stats: MyStats, at: number) => void;
}

export const STATS_CACHE_STORAGE_KEY = 'bj.statsCache.v1';

export const useStatsCache = create<StatsCacheState>()(
  persist(
    (set) => ({
      stats: null,
      fetchedAt: null,
      save: (stats, fetchedAt) => set({ stats, fetchedAt }),
    }),
    {
      name: STATS_CACHE_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ stats, fetchedAt }) => ({ stats, fetchedAt }),
    },
  ),
);
