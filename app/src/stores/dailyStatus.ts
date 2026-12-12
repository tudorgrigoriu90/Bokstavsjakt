import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { GameLanguage } from './settings';

/** One country's daily status: the last day played (its local date) and the streak. */
export interface CountryDailyStatus {
  lastPlayedDate: string | null;
  streak: number;
}

/**
 * What the device knows about the player's daily challenges (FR-100), per game country (OQ-70):
 * each country has its own challenge, day (Europe/Stockholm or Europe/Bucharest, YYYY-MM-DD) and
 * streak. Written by the daily challenge screens after `get_daily` / `submit_daily`; read by Home
 * and the local reminders to skip played days.
 */
export interface DailyStatusState {
  /** A country this device has not played yet, or that an older build did not know, is absent. */
  byLang: Partial<Record<GameLanguage, CountryDailyStatus>>;
  setStatus: (lang: GameLanguage, status: CountryDailyStatus) => void;
}

export const DAILY_STATUS_STORAGE_KEY = 'bj.dailyStatus.v1';

const EMPTY: CountryDailyStatus = { lastPlayedDate: null, streak: 0 };

export const useDailyStatus = create<DailyStatusState>()(
  persist(
    (set) => ({
      byLang: { sv: EMPTY, ro: EMPTY },
      setStatus: (lang, status) => set((s) => ({ byLang: { ...s.byLang, [lang]: status } })),
    }),
    {
      name: DAILY_STATUS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ byLang }) => ({ byLang }),
      // Version 0 (before BJ-358) held the Swedish status at the top level.
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Partial<CountryDailyStatus>;
        if (version === 0) {
          return {
            byLang: {
              sv: { lastPlayedDate: old.lastPlayedDate ?? null, streak: old.streak ?? 0 },
              ro: EMPTY,
            },
          };
        }
        return persisted as { byLang: Partial<Record<GameLanguage, CountryDailyStatus>> };
      },
    },
  ),
);

/** One country's status; a country without one has not been played (BJ-425). */
export function dailyOf(
  byLang: DailyStatusState['byLang'],
  lang: GameLanguage,
): CountryDailyStatus {
  return byLang[lang] ?? EMPTY;
}

/** One country's status, for components. */
export function useCountryDaily(lang: GameLanguage): CountryDailyStatus {
  return useDailyStatus((s) => dailyOf(s.byLang, lang));
}
