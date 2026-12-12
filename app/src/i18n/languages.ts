import { GAME_COUNTRIES, isCountryEnabled, type CountryFlags } from '../countries';
import { UI_DICTIONARIES, UI_LANGUAGE_CODES, UI_LANGUAGE_META } from './languages.gen';
import type { Dictionary, UiLanguageMeta } from './types';

/**
 * The app languages (BJ-425): one per text file `i18n/<code>.ts`, listed by the generated
 * `languages.gen.ts` (`npm run gen:countries`). App code never names a language by its code; it
 * reads this module. A new language is a new text file with its dictionary and `<code>Meta`.
 */
export type Language = (typeof UI_LANGUAGE_CODES)[number];

export const LANGUAGES: readonly Language[] = UI_LANGUAGE_CODES;

export const dictionaries: Readonly<Record<Language, Dictionary>> = UI_DICTIONARIES;

const META: Readonly<Record<Language, UiLanguageMeta>> = UI_LANGUAGE_META;

/**
 * The language of a new install and of a missing text: the first text file in registry order,
 * which is also the typed source of the keys (`Dictionary` in `./types`).
 */
export const DEFAULT_UI_LANGUAGE: Language = UI_LANGUAGE_CODES[0];

export function languageMeta(language: Language): UiLanguageMeta {
  return META[language];
}

/**
 * A language code from the server or from storage as an app language, or null: a language added
 * after this build has no texts here and is ignored.
 */
export function toLanguage(value: string | null | undefined): Language | null {
  return LANGUAGES.find((l) => l === value) ?? null;
}

/**
 * Languages a player may have (BJ-351): finished texts (`selectable`) of at least one country of
 * this build, so a language is not offered before its country can be played. What a picker shows
 * is `listedLanguages`. The game country is a separate setting (OQ-70).
 */
export const SELECTABLE_LANGUAGES: readonly Language[] = LANGUAGES.filter(
  (l) => META[l].selectable && GAME_COUNTRIES.some((c) => c.uiLanguage === l),
);

/**
 * The languages a picker lists: the selectable ones with an enabled country (remote config can
 * switch a country and so its language on or off), plus the player's current one.
 */
export function listedLanguages(
  flags: CountryFlags,
  current: Language | null,
): readonly Language[] {
  return SELECTABLE_LANGUAGES.filter(
    (l) =>
      l === current || GAME_COUNTRIES.some((c) => c.uiLanguage === l && isCountryEnabled(c, flags)),
  );
}
