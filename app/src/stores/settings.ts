import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Language = 'sv' | 'en';

/**
 * Languages players can pick in Settings. English UI texts exist, but rooms are played in Swedish
 * only (letters Å Ä Ö, Swedish dictionaries), so offering English would change the menus but not
 * the game. It stays hidden until English rooms ship; add 'en' here to show it again.
 */
export const SELECTABLE_LANGUAGES: readonly Language[] = ['sv'];

function selectable(language: Language): Language {
  return SELECTABLE_LANGUAGES.includes(language) ? language : 'sv';
}
/** Default chat mode for rooms this player creates (docs/API.md `ChatMode`). */
export type ChatDefault = 'off' | 'phrases' | 'free';

/** The player's preferences (FR-110). Synced to `profiles.settings` (see `settingsSync.ts`). */
export interface SettingsData {
  theme: ThemePreference;
  language: Language;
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
  /** Analytics / crash-reporting consent (ADR-0008): `null` = not asked yet, treated as no. */
  analyticsConsent: boolean | null;
}

/**
 * Device-local settings (FR-110). Persisted in AsyncStorage; the server copy in
 * `profiles.settings` is written by `settingsSync.ts`. Add new settings here with a default so
 * old persisted state still loads.
 */
export interface SettingsState extends SettingsData {
  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: Language) => void;
  update: (patch: Partial<SettingsData>) => void;
}

export const SETTINGS_STORAGE_KEY = 'bj.settings.v1';

export const DEFAULT_SETTINGS: SettingsData = {
  theme: 'system',
  language: 'sv',
  sound: true,
  music: false,
  haptics: true,
  reduceMotion: null,
  chatDefault: 'phrases',
  reminderEnabled: false,
  reminderTime: '18:00',
  analyticsConsent: null,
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
        return {
          ...current,
          ...stored,
          language: selectable(stored.language ?? current.language),
        };
      },
    },
  ),
);
