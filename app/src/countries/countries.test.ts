import { isContentLang } from '@bokstavsjakt/content';
import { COUNTRIES, parseCountryDefinition, type CountryDefinition } from '@bokstavsjakt/game-core';

import {
  COUNTRY_FLAGS,
  DEFAULT_GAME_LANGUAGE,
  GAME_COUNTRIES,
  countryLabel,
  countryName,
  countryOf,
  defaultCountryFor,
  diacriticsExamples,
  isCountryEnabled,
  listedCountries,
  roomCountry,
  toGameLanguage,
} from '.';

/** The test-only third country (Greek letters, disabled, no app text); never in the bundle. */
const qq: CountryDefinition = parseCountryDefinition(
  (
    jest.requireActual('../../../packages/game-core/test-vectors/countries/qq.json') as {
      definition: unknown;
    }
  ).definition,
);

const codes = (list: readonly { code: string }[]) => list.map((c) => c.code);

/**
 * Remote config that switches off every country added after Sweden and Romania, so these tests
 * keep their meaning when a country story adds one (docs/runbooks/add-a-country.md).
 */
const later = Object.fromEntries(
  GAME_COUNTRIES.filter((c) => !['sv', 'ro'].includes(c.code)).map((c) => [
    `country.${c.code}`,
    false,
  ]),
);

describe('the countries of this build (BJ-425)', () => {
  it('are the registry countries that have content, in registry order', () => {
    expect(codes(GAME_COUNTRIES)).toEqual(codes(COUNTRIES.filter((c) => isContentLang(c.code))));
    expect(codes(GAME_COUNTRIES).slice(0, 2)).toEqual(['sv', 'ro']);
    expect(DEFAULT_GAME_LANGUAGE).toBe('sv');
    expect(countryOf('ro').timeZone).toBe('Europe/Bucharest');
    expect(COUNTRY_FLAGS).toMatchObject({ sv: '🇸🇪', ro: '🇷🇴' });
    expect(Object.keys(COUNTRY_FLAGS)).toEqual(codes(GAME_COUNTRIES));
  });

  it('narrows a code from the server or from storage', () => {
    expect(toGameLanguage('ro')).toBe('ro');
    expect(toGameLanguage('sv')).toBe('sv');
    // A country added after this build, a malformed value, nothing at all.
    expect(toGameLanguage('qq')).toBeNull();
    expect(toGameLanguage('RO')).toBeNull();
    expect(toGameLanguage('')).toBeNull();
    expect(toGameLanguage(null)).toBeNull();
    expect(toGameLanguage(undefined)).toBeNull();
  });

  it('keeps a component below the room router total', () => {
    expect(roomCountry('ro')).toBe('ro');
    expect(roomCountry('qq')).toBe('sv');
  });
});

describe('which countries are listed', () => {
  it('follows the registry until remote config says otherwise', () => {
    expect(isCountryEnabled(countryOf('ro'), {})).toBe(true);
    expect(isCountryEnabled(countryOf('ro'), { 'country.ro': false })).toBe(false);
    expect(isCountryEnabled(qq, {})).toBe(false);
    expect(isCountryEnabled(qq, { 'country.qq': true })).toBe(true);
    // Another country's flag, or a feature flag, says nothing about this one.
    expect(isCountryEnabled(qq, { 'country.ro': true, publicRooms: true })).toBe(false);
  });

  it('lists the enabled countries in registry order, plus the current one', () => {
    expect(codes(listedCountries(later, 'sv'))).toEqual(['sv', 'ro']);
    expect(codes(listedCountries({ ...later, 'country.ro': false }, 'sv'))).toEqual(['sv']);
    // A player already in Romania keeps it, in its place.
    expect(codes(listedCountries({ ...later, 'country.ro': false }, 'ro'))).toEqual(['sv', 'ro']);
    expect(codes(listedCountries({ ...later, 'country.sv': false }, null))).toEqual(['ro']);
    // Without remote config, the registry decides.
    expect(codes(listedCountries({}, null))).toEqual(
      codes(GAME_COUNTRIES.filter((c) => c.enabled)),
    );
  });

  it('starts a new player in the country of the app language', () => {
    expect(defaultCountryFor('ro')).toBe('ro');
    expect(defaultCountryFor('sv')).toBe('sv');
    // English is no country's language; an unknown language neither.
    expect(defaultCountryFor('en')).toBe('sv');
    expect(defaultCountryFor('qq')).toBe('sv');
    // A switched-off country is not a starting point.
    expect(defaultCountryFor('ro', { 'country.ro': false })).toBe('sv');
  });
});

describe('country names', () => {
  it('reads Sweden and Romania as before in sv, en and ro', () => {
    expect(countryName('sv', 'sv')).toBe('Sverige');
    expect(countryName('ro', 'sv')).toBe('Rumänien');
    expect(countryName('sv', 'en')).toBe('Sweden');
    expect(countryName('ro', 'en')).toBe('Romania');
    expect(countryName('sv', 'ro')).toBe('Suedia');
    expect(countryName('ro', 'ro')).toBe('România');
  });

  it('falls back: a given name, the native name in its own language, else English', () => {
    expect(countryLabel(qq)).toEqual({ en: 'Testland', qq: 'Τεστλάνδη', sv: 'Testlandet' });
    expect(countryLabel(countryOf('ro'))).toEqual({
      en: 'Romania',
      ro: 'România',
      sv: 'Rumänien',
    });
    // An app language added later has no name for Sweden yet.
    expect(countryName('sv', 'qq')).toBe('Sweden');
  });
});

describe('the "diacritics are optional" examples', () => {
  it('come from the registry', () => {
    expect(diacriticsExamples(countryOf('ro'))).toBe('ș = s, ț = t, ă = a');
    expect(diacriticsExamples(countryOf('sv'))).toBeNull();
    expect(diacriticsExamples(qq)).toBe('ά = α, ς = σ');
  });
});
