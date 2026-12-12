import { useCallback } from 'react';
import { create } from 'zustand';

import {
  COUNTRY_FLAGS,
  countryName,
  listedCountries,
  type GameCountry,
  type GameLanguage,
} from '@/countries';
import { useLanguage } from '@/i18n';
import { listedLanguages, type Language } from '@/i18n/languages';
import { useSettings } from '@/stores/settings';
import { useAppVersion } from '@/version/appVersion';

export { COUNTRY_FLAGS };

/** The country's name in the UI language ("Rumänien", "România", "Romania"). */
export function useCountryName(): (lang: GameLanguage) => string {
  const ui = useLanguage();
  return useCallback((lang: GameLanguage) => countryName(lang, ui), [ui]);
}

/**
 * The countries the switch on Home and in Settings lists (BJ-425): the enabled ones (registry
 * default, remote config `country.<code>` wins) in registry order, plus the player's own.
 */
export function useListedCountries(): readonly GameCountry[] {
  const flags = useAppVersion((s) => s.flags);
  const current = useSettings((s) => s.gameLanguage);
  return listedCountries(flags, current);
}

/** The app languages the pickers list: those of enabled countries, plus the player's own. */
export function useListedLanguages(): readonly Language[] {
  const flags = useAppVersion((s) => s.flags);
  const current = useSettings((s) => s.language);
  return listedLanguages(flags, current);
}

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
