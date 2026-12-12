import { COUNTRIES } from '@bokstavsjakt/game-core';
import { readdirSync } from 'node:fs';

import {
  DEFAULT_UI_LANGUAGE,
  LANGUAGES,
  SELECTABLE_LANGUAGES,
  dictionaries,
  languageMeta,
  listedLanguages,
  toLanguage,
} from './languages';
import { UI_LANGUAGE_META } from './languages.gen';
import { GAME_COUNTRIES } from '../countries';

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

/** Flattens a dictionary to dotted key → text. */
function leaves(node: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else for (const [kk, vv] of leaves(v, key)) out.set(kk, vv);
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('app languages (BJ-425)', () => {
  it('are the text files of i18n/, each with its meta', () => {
    const files = readdirSync(__dirname)
      .filter((f) => /^[a-z]{2}\.ts$/u.test(f))
      .map((f) => f.slice(0, 2));
    expect([...LANGUAGES].sort()).toEqual(files.sort());
    expect(Object.keys(UI_LANGUAGE_META).sort()).toEqual(files.sort());
    for (const language of LANGUAGES) {
      const meta = languageMeta(language);
      expect([language, meta.name.trim().length > 0]).toEqual([language, true]);
      expect([language, meta.locale.split('-')[0]]).toEqual([language, language]);
      expect([language, meta.flag.length > 0]).toEqual([language, true]);
      expect([language, typeof meta.selectable]).toEqual([language, 'boolean']);
      expect([language, /^[a-z-]+$/u.test(meta.pages.privacy)]).toEqual([language, true]);
      expect([language, /^[a-z-]+$/u.test(meta.pages.terms)]).toEqual([language, true]);
    }
  });

  it('name themselves, with a locale and a flag', () => {
    expect(languageMeta('sv')).toMatchObject({ name: 'Svenska', locale: 'sv-SE', flag: '🇸🇪' });
    expect(languageMeta('ro')).toMatchObject({ name: 'Română', locale: 'ro-RO', flag: '🇷🇴' });
    expect(languageMeta('en')).toMatchObject({ name: 'English', locale: 'en-GB', flag: '🇬🇧' });
  });

  it('link the legal pages the registry names for a country of that language', () => {
    for (const country of COUNTRIES) {
      const language = toLanguage(country.uiLanguage);
      if (language === null || country.web === null) continue;
      expect([country.code, `${languageMeta(language).pages.privacy}.html`]).toEqual([
        country.code,
        country.web.privacy,
      ]);
      expect([country.code, `${languageMeta(language).pages.terms}.html`]).toEqual([
        country.code,
        country.web.terms,
      ]);
    }
  });

  it('offers Svenska and Română first (English stays hidden, OQ-61)', () => {
    expect(SELECTABLE_LANGUAGES.slice(0, 2)).toEqual(['sv', 'ro']);
    expect(SELECTABLE_LANGUAGES).not.toContain('en');
    expect(DEFAULT_UI_LANGUAGE).toBe('sv');
  });

  it("hides a language while its country is switched off, except the player's own", () => {
    expect(listedLanguages(later, null)).toEqual(['sv', 'ro']);
    expect(listedLanguages({ ...later, 'country.ro': false }, 'sv')).toEqual(['sv']);
    expect(listedLanguages({ ...later, 'country.ro': false }, 'ro')).toEqual(['sv', 'ro']);
    // A language that is not selectable is not listed even when it is the current one.
    expect(listedLanguages(later, 'en')).toEqual(['sv', 'ro']);
  });

  it('narrows a code from the server or from storage', () => {
    expect(toLanguage('ro')).toBe('ro');
    expect(toLanguage('en')).toBe('en');
    expect(toLanguage('qq')).toBeNull();
    expect(toLanguage(null)).toBeNull();
    expect(toLanguage(undefined)).toBeNull();
  });
});

describe('every dictionary (FR-162 key parity)', () => {
  const source = leaves(dictionaries[DEFAULT_UI_LANGUAGE]);

  it.each(LANGUAGES.map((language) => [language] as const))(
    '%s has exactly the keys and {placeholders} of the source language, and no empty text',
    (language) => {
      const d = leaves(dictionaries[language]);
      expect([...d.keys()].sort()).toEqual([...source.keys()].sort());
      for (const [key, text] of source) {
        expect([key, placeholders(d.get(key) ?? '')]).toEqual([key, placeholders(text)]);
        expect([key, (d.get(key) ?? '').trim().length > 0]).toEqual([key, true]);
      }
    },
  );
});
