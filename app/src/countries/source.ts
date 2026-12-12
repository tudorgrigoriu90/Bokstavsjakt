import { isContentLang, type ContentLang } from '@bokstavsjakt/content';
import { COUNTRIES, type CountryDefinition, type LanguageCode } from '@bokstavsjakt/game-core';

/** The code of a country this build can play: in the registry and with content. */
export type GameLanguage = Extract<LanguageCode, ContentLang>;

/** A registry row of a country this build can play. */
export type GameCountry = CountryDefinition & { readonly code: GameLanguage };

const playable = (country: CountryDefinition): country is GameCountry =>
  isContentLang(country.code);

/**
 * The countries of this build in registry order (BJ-425). This file is the app's only source of
 * them: everything else reads `../countries`, and a test replaces this list (`jest.mock`) to add
 * a fixture country.
 */
export const GAME_COUNTRIES: readonly GameCountry[] = COUNTRIES.filter(playable);
