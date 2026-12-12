import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vectors from '../test-vectors/countries/qq.json';
import {
  COUNTRIES,
  DEFAULT_LANGUAGE,
  defaultSettings,
  formatShareDate,
  getLanguage,
  isLanguageCode,
  LANGUAGE_CODE_PATTERN,
  LANGUAGE_CODES,
  parseCountryDefinition,
  ROOM_LANGUAGES,
  startsWithLetter,
  validateSettings,
} from '../src';

const DIR = join(__dirname, '..', 'src', 'languages');
const files = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''));

describe('country registry (BJ-425)', () => {
  it('has one row per registry file, and nothing else decides which countries exist', () => {
    expect([...LANGUAGE_CODES].sort()).toEqual(files.sort());
    expect(COUNTRIES.map((c) => c.code)).toEqual([...LANGUAGE_CODES]);
    expect(ROOM_LANGUAGES).toBe(LANGUAGE_CODES);
  });

  it('lists the countries by their order, without ties', () => {
    const orders = COUNTRIES.map((c) => c.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect(new Set(orders).size).toBe(orders.length);
    expect(DEFAULT_LANGUAGE).toBe(COUNTRIES[0]?.code);
  });

  it.each(LANGUAGE_CODES.map((code) => [code, getLanguage(code)] as const))(
    '%s: the file is named by its code and is the frozen registry row',
    (code, country) => {
      const raw = JSON.parse(readFileSync(join(DIR, `${code}.json`), 'utf8')) as { code: string };
      expect(raw.code).toBe(code);
      expect(COUNTRIES).toContain(country);
      expect(Object.isFrozen(country)).toBe(true);
      expect(code).toMatch(LANGUAGE_CODE_PATTERN);
      expect(country.uiLanguage).toMatch(LANGUAGE_CODE_PATTERN);
      expect([...country.flag].length).toBeGreaterThan(0);
      // Every fold shown as a hint is a real fold of the country.
      for (const [from, to] of country.diacriticsHint) expect(country.folding[from]).toBe(to);
    },
  );

  it('Sweden and Romania keep their place, flag, time zone and app language', () => {
    expect(LANGUAGE_CODES.slice(0, 2)).toEqual(['sv', 'ro']);
    expect(getLanguage('sv')).toMatchObject({
      flag: '🇸🇪',
      name: 'Sverige',
      nameEn: 'Sweden',
      uiLanguage: 'sv',
      timeZone: 'Europe/Stockholm',
      utcOffsetMinutes: 60,
      enabled: true,
      diacriticsHint: [],
      profanityLists: ['sv', 'en'],
      web: { privacy: 'integritet.html', terms: 'villkor.html' },
    });
    expect(getLanguage('ro')).toMatchObject({
      flag: '🇷🇴',
      name: 'România',
      nameEn: 'Romania',
      uiLanguage: 'ro',
      timeZone: 'Europe/Bucharest',
      utcOffsetMinutes: 120,
      enabled: true,
      diacriticsHint: [
        ['ș', 's'],
        ['ț', 't'],
        ['ă', 'a'],
      ],
      profanityLists: ['ro', 'en'],
      store: { playLocale: 'ro' },
    });
    expect(getLanguage('sv').defaultCategories).toHaveLength(8);
    expect(getLanguage('ro').defaultCategories[0]).toBe('klassiker.oras');
  });

  it('knows its own codes and nothing else (a newer server may send more)', () => {
    expect(isLanguageCode('sv')).toBe(true);
    expect(isLanguageCode('ro')).toBe(true);
    expect(isLanguageCode('qq')).toBe(false);
    expect(isLanguageCode('SV')).toBe(false);
    expect(isLanguageCode(undefined)).toBe(false);
    expect(isLanguageCode(7)).toBe(false);
  });

  it('room settings of an unknown country are invalid, whatever the wire format allows', () => {
    const settings = { ...defaultSettings(), language: 'qq' as 'sv' };
    expect(validateSettings(settings, { isPro: false, ownedPacks: [] })).toEqual({
      ok: false,
      code: 'invalid_settings',
      path: 'language',
    });
  });
});

describe('a third, test-only country (BJ-425)', () => {
  const qq = parseCountryDefinition(vectors.definition);

  it('is data only: not in the registry, disabled, with an app language nobody has', () => {
    expect(isLanguageCode(qq.code)).toBe(false);
    expect(qq.enabled).toBe(false);
    expect(COUNTRIES.some((c) => c.uiLanguage === qq.uiLanguage)).toBe(false);
    expect(qq.store).toBeNull();
    expect(qq.web).toBeNull();
    expect(qq.names).toEqual({ sv: 'Testlandet' });
  });

  it('has a non-Latin alphabet and a default pool that leaves letters out', () => {
    expect(qq.alphabet).toHaveLength(24);
    expect(qq.alphabet.filter((l) => !qq.defaultPool.includes(l))).toEqual(['Ξ', 'Ψ']);
  });
});

describe('rules a country can set (BJ-425)', () => {
  const qq = parseCountryDefinition(vectors.definition);
  const sv = getLanguage('sv');

  it('the first-letter rule: the article or the next word (BJ-386), or only the next word', () => {
    expect(sv.firstLetterArticle).toBe('either');
    expect(startsWithLetter('The Who', 'T', 'sv')).toBe(true);
    expect(startsWithLetter('The Who', 'W', 'sv')).toBe(true);
    expect(qq.firstLetterArticle).toBe('next');
    expect(startsWithLetter('η Αθήνα', 'Α', qq)).toBe(true);
    expect(startsWithLetter('η Αθήνα', 'Η', qq)).toBe(false);
    // An article alone is the answer's only word, so its letter counts.
    expect(startsWithLetter('η', 'Η', qq)).toBe(true);
    const either = parseCountryDefinition({ ...vectors.definition, firstLetterArticle: undefined });
    expect(either.firstLetterArticle).toBe('either');
    expect(startsWithLetter('η Αθήνα', 'Η', either)).toBe(true);
  });

  it('the date pattern of the share card ("11 dec", "11. Δεκ")', () => {
    expect(sv.dateFormat).toBe('{day} {month}');
    expect(formatShareDate('2026-12-11', 'sv')).toBe('11 dec');
    expect(qq.dateFormat).toBe('{day}. {month}');
    expect(formatShareDate('2026-12-11', qq)).toBe('11. Δεκ');
    expect(
      parseCountryDefinition({ ...vectors.definition, dateFormat: undefined }).dateFormat,
    ).toBe('{day} {month}');
    expect(formatShareDate('2026-05-01', { ...qq, dateFormat: '{month} {day}' })).toBe('Μαΐ 1');
  });
});

describe('parseCountryDefinition rejects bad data', () => {
  const base = vectors.definition;
  const listed = {
    ...base,
    enabled: true,
    store: {
      playLocale: 'qq-QQ',
      headings: { title: 'T', short: 'S', full: 'F' },
      phrases: ['no ads'],
    },
    web: { privacy: 'privacy-qq.html', terms: 'terms-qq.html' },
  };

  it('accepts a listed country with store and web', () => {
    const country = parseCountryDefinition(listed);
    expect(country.store?.headings.full).toBe('F');
    expect(country.web).toEqual({ privacy: 'privacy-qq.html', terms: 'terms-qq.html' });
  });

  it.each<[string, unknown]>([
    ['not a language at all', { code: 'qq' }],
    ['a three-letter code', { ...base, code: 'qqq' }],
    ['an upper-case code', { ...base, code: 'QQ' }],
    ['no order', { ...base, order: undefined }],
    ['order 0', { ...base, order: 0 }],
    ['a fractional order', { ...base, order: 1.5 }],
    ['enabled that is not a boolean', { ...base, enabled: 'yes' }],
    ['no flag', { ...base, flag: '' }],
    ['no name', { ...base, name: undefined }],
    ['no English name', { ...base, nameEn: 3 }],
    ['names that is not an object', { ...base, names: ['Testland'] }],
    ['a name under a bad code', { ...base, names: { swe: 'Testlandet' } }],
    ['an empty name', { ...base, names: { sv: '' } }],
    ['a name that is not text', { ...base, names: { sv: 1 } }],
    ['an app language that is not a code', { ...base, uiLanguage: 'greek' }],
    ['no UTC offset', { ...base, utcOffsetMinutes: undefined }],
    ['a UTC offset that is not a number', { ...base, utcOffsetMinutes: '120' }],
    ['a fractional UTC offset', { ...base, utcOffsetMinutes: 0.5 }],
    ['a UTC offset off the quarter hour', { ...base, utcOffsetMinutes: 50 }],
    ['a UTC offset beyond 14 hours', { ...base, utcOffsetMinutes: 900 }],
    ['a hint that is not an array', { ...base, diacriticsHint: 'ά = α' }],
    ['a hint entry that is not a pair', { ...base, diacriticsHint: ['ά'] }],
    ['a hint with a non-string', { ...base, diacriticsHint: [['ά', 1]] }],
    ['a hint that is not a fold', { ...base, diacriticsHint: [['ά', 'ω']] }],
    ['profanity lists that are not codes', { ...base, profanityLists: ['english'] }],
    ['default categories that are not a list', { ...base, defaultCategories: 'klassiker.stad' }],
    ['a store that is not an object', { ...base, store: 'qq-QQ' }],
    ['a store without headings', { ...listed, store: { ...listed.store, headings: null } }],
    ['a store without a locale', { ...listed, store: { ...listed.store, playLocale: '' } }],
    ['web that is not an object', { ...base, web: [] }],
    ['a web page that is not a file name', { ...listed, web: { ...listed.web, terms: '/t' } }],
    ['enabled without a store', { ...listed, store: null }],
    ['enabled without web pages', { ...listed, web: null }],
    ['an unknown first-letter rule', { ...base, firstLetterArticle: 'article' }],
    ['a date pattern without the day', { ...base, dateFormat: '{month}' }],
    ['a date pattern without the month', { ...base, dateFormat: '{day}.' }],
    ['a date pattern that is not text', { ...base, dateFormat: 1 }],
  ])('%s', (_name, data) => {
    expect(() => parseCountryDefinition(data)).toThrow(/Invalid language definition/);
  });
});
