import { create } from 'zustand';

import type { Translate } from '@/i18n';
import { GAME_LANGUAGES, useSettings, type GameLanguage } from '@/stores/settings';

/** Flag per game country (shown beside the name; the name is what screen readers read). */
export const COUNTRY_FLAGS: Record<GameLanguage, string> = { sv: '🇸🇪', ro: '🇷🇴' };

/** The country's name in the UI language ("Rumänien", "România", "Romania"). */
export function countryName(t: Translate, lang: GameLanguage): string {
  return t(lang === 'ro' ? 'country.name.ro' : 'country.name.sv');
}

/** Countries in the order the switch lists them. */
export const COUNTRIES: readonly GameLanguage[] = GAME_LANGUAGES;

interface CountryNoticeState {
  /** The country just switched to, while the notice is up (BJ-358). */
  shown: GameLanguage | null;
  /** Bumped on every switch so the same country twice replays the notice. */
  id: number;
  show: (lang: GameLanguage) => void;
  dismiss: () => void;
}

export const useCountryNotice = create<CountryNoticeState>()((set) => ({
  shown: null,
  id: 0,
  show: (lang) => set((s) => ({ shown: lang, id: s.id + 1 })),
  dismiss: () => set({ shown: null }),
}));

/**
 * Switches the game country (OQ-70) and, when it changed, shows the Kubi flag notice in the UI
 * language ("Nu spelar du i Rumänien!" / "Acum joci în România!"). Home, the daily challenge,
 * seasons, the store and new rooms follow at once.
 */
export function switchCountry(lang: GameLanguage): void {
  if (useSettings.getState().gameLanguage === lang) return;
  useSettings.getState().setGameLanguage(lang);
  useCountryNotice.getState().show(lang);
}
