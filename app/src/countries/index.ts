import type { ContentLabel, ThemeId } from '@bokstavsjakt/content';
import type { CountryDefinition } from '@bokstavsjakt/game-core';

import { GAME_COUNTRIES, type GameCountry, type GameLanguage } from './source';

/**
 * The app's countries (BJ-425). A country is data: its registry row in game-core
 * (`src/languages/<code>.json`) and its content. App code never names a country or a language
 * by its code; it asks this module (and `i18n/languages` for the app languages). The rule is
 * checked by `noCountryLiterals.test.ts`.
 */
export { GAME_COUNTRIES };
export type { GameCountry, GameLanguage };

const BY_CODE: ReadonlyMap<string, GameCountry> = new Map(GAME_COUNTRIES.map((c) => [c.code, c]));

/** The first country of the registry: what a player has before choosing one. */
export const DEFAULT_GAME_LANGUAGE: GameLanguage = (GAME_COUNTRIES[0] as GameCountry).code;

/**
 * A country code from the server or from storage as a country of this build, or null. The code
 * may belong to a country added after this build (docs/API.md `Lang`): such a room, setting or
 * draft is hidden or ignored, never guessed.
 */
export function toGameLanguage(value: string | null | undefined): GameLanguage | null {
  return BY_CODE.get(value ?? '')?.code ?? null;
}

export function countryOf(code: GameLanguage): GameCountry {
  return BY_CODE.get(code) as GameCountry;
}

/**
 * A room's country for the screens below the room router. The router has already turned a room
 * of an unknown country away (`RoomScreen`), so the default only keeps this total.
 */
export function roomCountry(code: string): GameLanguage {
  return toGameLanguage(code) ?? DEFAULT_GAME_LANGUAGE;
}

/** Remote config flags (`app_config.flags`); `country.<code>` switches a country on or off. */
export type CountryFlags = Readonly<Record<string, boolean>>;

/** Whether a country is offered: the registry's `enabled` unless remote config overrides it. */
export function isCountryEnabled(
  country: Pick<CountryDefinition, 'code' | 'enabled'>,
  flags: CountryFlags,
): boolean {
  return flags[`country.${country.code}`] ?? country.enabled;
}

/**
 * The countries a picker lists, in registry order: the enabled ones, plus the player's current
 * country even when it has since been switched off, so what they already have stays valid.
 */
export function listedCountries(
  flags: CountryFlags,
  current: GameLanguage | null,
): readonly GameCountry[] {
  return GAME_COUNTRIES.filter((c) => c.code === current || isCountryEnabled(c, flags));
}

/**
 * The country a new player starts in: the first enabled country whose app language is `ui`,
 * else the default country.
 */
export function defaultCountryFor(ui: string, flags: CountryFlags = {}): GameLanguage {
  const own = GAME_COUNTRIES.find((c) => c.uiLanguage === ui && isCountryEnabled(c, flags));
  return own?.code ?? DEFAULT_GAME_LANGUAGE;
}

/**
 * A country's name per app language: the names the registry gives, its own name in its own
 * language, and English for every other language (read it with `labelText` or `countryName`).
 */
export function countryLabel(
  country: Pick<CountryDefinition, 'name' | 'nameEn' | 'names' | 'uiLanguage'>,
): ContentLabel {
  return { en: country.nameEn, [country.uiLanguage]: country.name, ...country.names };
}

/** The country's name in an app language ("Rumänien", "România", "Romania"). */
export function countryName(code: GameLanguage, ui: string): string {
  const label = countryLabel(countryOf(code));
  return label[ui] ?? label.en;
}

/**
 * The theme about the room's own country. Its id is a content id shared by every country (it was
 * named in the first market); its title is the country's name (`countryLabel`) and its
 * categories mean different things in each country, so their names are never cross-translated.
 */
export const COUNTRY_THEME: ThemeId = 'sverige';

/** Flag per country (shown beside the name; the name is what screen readers read). */
export const COUNTRY_FLAGS: Readonly<Record<GameLanguage, string>> = Object.fromEntries(
  GAME_COUNTRIES.map((c) => [c.code, c.flag]),
) as Record<GameLanguage, string>;

/**
 * The examples of the "diacritics are optional" hint ("ș = s, ț = t, ă = a"), or null for a
 * country that has none: every letter counts as written there.
 */
export function diacriticsExamples(
  country: Pick<CountryDefinition, 'diacriticsHint'>,
): string | null {
  if (country.diacriticsHint.length === 0) return null;
  return country.diacriticsHint.map(([typed, countsAs]) => `${typed} = ${countsAs}`).join(', ');
}
