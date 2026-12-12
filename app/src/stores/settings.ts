import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Language = 'sv' | 'en' | 'ro';

/**
 * Languages players can pick on the first screen and in Settings (BJ-351): Svenska and Română.
 * English UI texts exist but stay hidden (OQ-61); add 'en' here to show them again. The game
 * country is a separate setting (`gameLanguage`, OQ-70).
 */
export const SELECTABLE_LANGUAGES: readonly Language[] = ['sv', 'ro'];

function selectable(language: Language): Language {
  return SELECTABLE_LANGUAGES.includes(language) ? language : 'sv';
}
/** The country whose game is played (OQ-70): letters, categories, daily challenge, seasons. */
export type GameLanguage = 'sv' | 'ro';
export const GAME_LANGUAGES: readonly GameLanguage[] = ['sv', 'ro'];

/** The country a new player starts in: Romania for a Romanian UI, otherwise Sweden. */
export function defaultGameLanguage(language: Language): GameLanguage {
  return language === 'ro' ? 'ro' : 'sv';
}

function gameLanguageOf(value: unknown, fallback: GameLanguage): GameLanguage {
  return GAME_LANGUAGES.includes(value as GameLanguage) ? (value as GameLanguage) : fallback;
}

/** Default chat mode for rooms this player creates (docs/API.md `ChatMode`). */
export type ChatDefault = 'off' | 'phrases' | 'free';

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
  /** Daily reminder (FR-100): opt-in, so off by default. */
  reminderEnabled: boolean;
  /** "HH:MM", local time; default 18:00. */
  reminderTime: string;
  /**
   * Evening "play with a friend" reminder (BJ-453): opt-in, device-local like the OS permission,
   * never synced to the server copy.
   */
  friendReminder: boolean;
  /** Analytics / crash-reporting consent (ADR-0008): `null` = not asked yet, treated as no. */
  analyticsConsent: boolean | null;
  /** Friends list on the daily leaderboard (FR-072, BJ-349): opt-in, so off by default. */
  friendsLeaderboard: boolean;
  /**
   * Room invite pushes from friends (FR-101, BJ-241): opt-in, device-local (the token belongs to
   * this device), never synced to the server copy.
   */
  invitePush: boolean;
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
  language: 'sv',
  gameLanguage: 'sv',
  sound: true,
  music: false,
  haptics: true,
  reduceMotion: null,
  chatDefault: 'phrases',
  reminderEnabled: false,
  reminderTime: '18:00',
  friendReminder: false,
  analyticsConsent: null,
  friendsLeaderboard: false,
  invitePush: false,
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
        return {
          ...current,
          ...stored,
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
