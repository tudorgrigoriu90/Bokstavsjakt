import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  DEFAULT_GAME_LANGUAGE,
  defaultCountryFor,
  toGameLanguage,
  type CountryFlags,
  type GameLanguage,
} from '../countries';
import {
  DEFAULT_UI_LANGUAGE,
  SELECTABLE_LANGUAGES,
  toLanguage,
  type Language,
} from '../i18n/languages';

export type ThemePreference = 'system' | 'light' | 'dark';
export type { GameLanguage, Language };

/**
 * Languages players can pick on the first screen and in Settings (BJ-351, BJ-425): the app
 * languages with finished texts and a country (`i18n/languages.ts`). English UI texts exist but
 * stay hidden (OQ-61). The game country is a separate setting (`gameLanguage`, OQ-70).
 */
export { SELECTABLE_LANGUAGES };

/** A language from storage or the server as a selectable one, else the default. */
function selectable(language: string | undefined): Language {
  const known = toLanguage(language);
  return known !== null && SELECTABLE_LANGUAGES.includes(known) ? known : DEFAULT_UI_LANGUAGE;
}

/** The country a new player starts in: the country of the app language, else the default. */
export function defaultGameLanguage(language: Language, flags: CountryFlags = {}): GameLanguage {
  return defaultCountryFor(language, flags);
}

function gameLanguageOf(value: string | undefined, fallback: GameLanguage): GameLanguage {
  return toGameLanguage(value) ?? fallback;
}

/** Default chat mode for rooms this player creates (docs/API.md `ChatMode`). */
export type ChatDefault = 'off' | 'phrases' | 'free';

/** How a round's answers are laid out (BJ-463): every field in a list, or one category per card. */
export type AnswerLayout = 'list' | 'cards';

/** The player's preferences (FR-110). Synced to `profiles.settings` (see `settingsSync.ts`). */
export interface SettingsData {
  theme: ThemePreference;
  language: Language;
  /** The game country (BJ-358); independent of the UI language. */
  gameLanguage: GameLanguage;
  sound: boolean;
  music: boolean;
  haptics: boolean;
  /** `null` follows the OS "reduce motion" setting (NFR-ACC-4). */
  reduceMotion: boolean | null;
  chatDefault: ChatDefault;
  /**
   * Daily reminder (FR-100): on by default since BJ-489 (owner decision 2026-12-17); the OS
   * permission is asked once after the first finished game (`askNotificationsOnce`).
   */
  reminderEnabled: boolean;
  /** "HH:MM", local time; default 18:00. */
  reminderTime: string;
  /**
   * Evening "play with a friend" reminder (BJ-453): on by default since BJ-488 (owner decision
   * 2026-12-17). Device-local like the OS permission, never synced to the server copy.
   */
  friendReminder: boolean;
  /** The one-time notification permission ask (BJ-488) has happened on this device. */
  notificationsAsked: boolean;
  /** Analytics / crash-reporting consent (ADR-0008): `null` = not asked yet, treated as no. */
  analyticsConsent: boolean | null;
  /** Friends list on the daily leaderboard (FR-072, BJ-349): opt-in, so off by default. */
  friendsLeaderboard: boolean;
  /**
   * Room invite pushes from friends (FR-101, BJ-241): on by default since BJ-489; the token is
   * registered after the one-time permission ask. Device-local (the token belongs to this
   * device), never synced to the server copy.
   */
  invitePush: boolean;
  /**
   * The player closed the Android "Manage app if unused" hint on Home (BJ-462); device-local,
   * never synced to the server copy.
   */
  unusedAppHintDismissed: boolean;
  /** The answer layout (BJ-463); device-local, never synced to the server copy. */
  answerLayout: AnswerLayout;
  /** When the Pro benefits carousel was last shown (BJ-470, ms); device-local, never synced. */
  proPromoShownAt: number | null;
  /** How many times the Pro carousel was shown (BJ-491), for the growing gaps; device-local. */
  proPromoShownCount: number;
  /**
   * A local change not yet uploaded to the server copy (BJ-384): it wins over the server copy at
   * the next start, so a withdrawn consent is never undone by a failed upload.
   */
  unsyncedChanges: boolean;
}

/**
 * Device-local settings (FR-110). Persisted in AsyncStorage; the server copy in
 * `profiles.settings` is written by `settingsSync.ts`. Add new settings here with a default so
 * old persisted state still loads.
 */
export interface SettingsState extends SettingsData {
  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: Language) => void;
  setGameLanguage: (gameLanguage: GameLanguage) => void;
  update: (patch: Partial<SettingsData>) => void;
}

export const SETTINGS_STORAGE_KEY = 'bj.settings.v1';

export const DEFAULT_SETTINGS: SettingsData = {
  theme: 'system',
  language: DEFAULT_UI_LANGUAGE,
  gameLanguage: DEFAULT_GAME_LANGUAGE,
  sound: true,
  music: false,
  haptics: true,
  reduceMotion: null,
  chatDefault: 'phrases',
  reminderEnabled: true,
  reminderTime: '18:00',
  friendReminder: true,
  notificationsAsked: false,
  analyticsConsent: null,
  friendsLeaderboard: false,
  invitePush: true,
  unusedAppHintDismissed: false,
  answerLayout: 'list',
  proPromoShownAt: null,
  proPromoShownCount: 0,
  unsyncedChanges: false,
};

const DATA_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof SettingsData)[];

/** Only the data fields (no setters); used for persistence and the server copy. */
export function pickSettings(state: SettingsData): SettingsData {
  const out = {} as Record<keyof SettingsData, unknown>;
  for (const key of DATA_KEYS) out[key] = state[key];
  return out as unknown as SettingsData;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language: selectable(language) }),
      setGameLanguage: (gameLanguage) => set({ gameLanguage }),
      update: (patch) =>
        set(
          patch.language === undefined ? patch : { ...patch, language: selectable(patch.language) },
        ),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state): SettingsData => pickSettings(state),
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<SettingsData>;
        const language = selectable(stored.language ?? current.language);
        // BJ-489: an install from before the one-time ask gets every notification on, once.
        const notifications =
          stored.notificationsAsked === true
            ? {}
            : { reminderEnabled: true, friendReminder: true, invitePush: true };
        return {
          ...current,
          ...stored,
          ...notifications,
          language,
          gameLanguage: gameLanguageOf(stored.gameLanguage, defaultGameLanguage(language)),
        };
      },
    },
  ),
);

/** The game country (OQ-70): what Home, the daily challenge, solo and new rooms follow. */
export function useGameLanguage(): GameLanguage {
  return useSettings((s) => s.gameLanguage);
}
