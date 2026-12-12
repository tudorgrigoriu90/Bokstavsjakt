import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getLanguage, isLanguageCode, LANGUAGE_CODES } from '@bokstavsjakt/game-core';
import {
  CATEGORY_THEMES,
  CONTENT_LANGS,
  countryContent,
  countryThemes,
  defaultCategoryIds,
  DICTIONARY_TYPES,
  dictionaryTypes,
  extraPhraseTexts,
  getCategoryLibrary,
  getClubDrops,
  getPacks,
  getQuickPhrase,
  getSchoolPacks,
  getSeasonalSets,
  isContentLang,
  labelIn,
  libraryFromRows,
  LICENCE_ENTRIES,
  phraseText,
  PROFANITY_LISTS,
} from '../src';

// BJ-425: a country's content is the folder `src/<code>/` plus its bundles. These checks run for
// every country by themselves, so a new country adds files and edits no test.
const SRC = join(__dirname, '..', 'src');
const folders = readdirSync(SRC, { withFileTypes: true })
  .filter((e) => e.isDirectory() && /^[a-z]{2}$/.test(e.name))
  .map((e) => e.name);

describe('content countries (BJ-425)', () => {
  it('are the folders src/<code>/, each a country of the registry, in registry order', () => {
    expect([...CONTENT_LANGS].sort()).toEqual(folders.sort());
    expect(CONTENT_LANGS.every((lang) => isLanguageCode(lang))).toBe(true);
    expect([...CONTENT_LANGS]).toEqual(LANGUAGE_CODES.filter((c) => isContentLang(c)));
    expect(CONTENT_LANGS.slice(0, 2)).toEqual(['sv', 'ro']);
  });

  it('knows which countries have content (a registry country may have none yet)', () => {
    expect(isContentLang('sv')).toBe(true);
    expect(isContentLang('qq')).toBe(false);
    expect(isContentLang('toString')).toBe(false);
    expect(isContentLang(null)).toBe(false);
  });

  describe.each(CONTENT_LANGS)('%s', (lang) => {
    const library = getCategoryLibrary(lang);
    const ids = new Set(library.map((c) => c.id));
    // A country whose story 2 (dictionaries) is done but not story 3 (library) has a content
    // module with an empty library and no default categories yet (docs/runbooks/add-a-country.md).
    const inProgress = getLanguage(lang).defaultCategories.length === 0;

    it('has a library with unique ids, named in its own language and in English', () => {
      expect(library.length).toBeGreaterThanOrEqual(inProgress ? 0 : 60);
      if (inProgress) expect(library).toEqual([]);
      expect(ids.size).toBe(library.length);
      for (const c of library) {
        expect(c.id).toMatch(/^[a-z]+\.[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(c.id.startsWith(`${c.theme}.`)).toBe(true);
        expect((c.name[lang] ?? '').length).toBeGreaterThan(0);
        expect(c.name.en.length).toBeGreaterThan(0);
      }
      expect(countryContent(lang).categories).toBe(library);
    });

    it('starts a new room with 8 categories of its own library (the registry list)', () => {
      const defaults = defaultCategoryIds(lang);
      expect(defaults).toBe(getLanguage(lang).defaultCategories);
      expect(defaults).toHaveLength(inProgress ? 0 : 8);
      for (const id of defaults) expect([id, ids.has(id)]).toEqual([id, true]);
    });

    it('uses only dictionaries it ships', () => {
      const shipped = dictionaryTypes(lang);
      const used = [
        ...library,
        ...getSeasonalSets(lang).flatMap((s) => s.categories),
        ...getPacks(lang).flatMap((p) => p.categories),
        ...getClubDrops(lang).flatMap((d) => d.categories),
        ...getSchoolPacks(lang).flatMap((p) => p.categories),
      ].flatMap((c) => (c.dict === null ? [] : [[c.id, c.dict] as const]));
      for (const [id, dict] of used) expect([id, shipped.includes(dict)]).toEqual([id, true]);
      for (const dict of shipped) expect(DICTIONARY_TYPES).toContain(dict);
    });

    it('names its themes; a theme without a name reads in English', () => {
      const themes = countryThemes(lang);
      expect(themes.map((t) => t.id)).toEqual(CATEGORY_THEMES.map((t) => t.id));
      const names = countryContent(lang).themeNames;
      for (const t of themes) {
        expect(t.name.en).toBe(CATEGORY_THEMES.find((x) => x.id === t.id)?.name.en);
        expect(labelIn(t.name, lang)).toBe(names[t.id] ?? t.name.en);
      }
      // Every theme that has categories has a name.
      for (const c of library)
        expect([c.theme, names[c.theme] !== undefined]).toEqual([c.theme, true]);
    });

    it('has seasons, packs and drops with ids no other country uses', () => {
      const own = [
        ...getSeasonalSets(lang).map((s) => s.id),
        ...getPacks(lang).map((p) => p.id),
        ...getClubDrops(lang).map((d) => d.id),
        ...getSchoolPacks(lang).map((p) => p.id),
      ];
      expect(new Set(own).size).toBe(own.length);
      for (const other of CONTENT_LANGS.filter((l) => l !== lang)) {
        const theirs = new Set([
          ...getSeasonalSets(other).map((s) => s.id),
          ...getPacks(other).map((p) => p.id),
        ]);
        expect(own.filter((id) => theirs.has(id))).toEqual([]);
      }
      for (const s of getSeasonalSets(lang)) expect(s.lang).toBe(lang);
      for (const d of getClubDrops(lang)) expect(d.lang).toBe(lang);
    });

    it('is on the licence list: the library and every dictionary bundle', () => {
      const entry = LICENCE_ENTRIES.find((e) => e.id === `content.${lang}.categories`);
      expect(entry?.count).toBe(library.length);
      expect(entry?.title).toBe(countryContent(lang).library.title);
      for (const dict of dictionaryTypes(lang)) {
        expect(LICENCE_ENTRIES.some((e) => e.id === `dict.${lang}.${dict}`)).toBe(true);
      }
      expect(existsSync(join(__dirname, '..', 'dictionaries', lang))).toBe(true);
    });

    it('filters text with profanity lists that exist', () => {
      const lists = getLanguage(lang).profanityLists;
      expect(lists.length).toBeGreaterThan(0);
      expect(lists.some((l) => Object.hasOwn(PROFANITY_LISTS, l))).toBe(true);
    });
  });

  it('Romania has no Romanian name for the school theme', () => {
    expect(countryThemes('ro').find((t) => t.id === 'skola')?.name).toEqual({ en: 'School' });
    expect(countryThemes('sv').find((t) => t.id === 'skola')?.name).toEqual({
      en: 'School',
      sv: 'Skola',
    });
  });
});

describe('libraryFromRows', () => {
  it('builds ids, names and dictionaries from rows, in theme order', () => {
    const library = libraryFromRows(
      'qq',
      [{ id: 'klassiker' }, { id: 'mat' }, { id: 'sport' }],
      {
        mat: [['frukt', 'Φρούτο', 'Fruit']],
        klassiker: [
          ['stad', 'Πόλη', 'City'],
          ['vin', 'Κρασί', 'Wine', false],
        ],
      },
      { 'klassiker.stad': 'stad' },
    );
    expect(library).toEqual([
      {
        id: 'klassiker.stad',
        theme: 'klassiker',
        name: { qq: 'Πόλη', en: 'City' },
        dict: 'stad',
        familySafe: true,
      },
      {
        id: 'klassiker.vin',
        theme: 'klassiker',
        name: { qq: 'Κρασί', en: 'Wine' },
        dict: null,
        familySafe: false,
      },
      {
        id: 'mat.frukt',
        theme: 'mat',
        name: { qq: 'Φρούτο', en: 'Fruit' },
        dict: null,
        familySafe: true,
      },
    ]);
    expect(Object.isFrozen(library)).toBe(true);
  });
});

describe('quick phrases in app languages added as data', () => {
  const snyggt = getQuickPhrase('snyggt');

  it('reads a phrase in the app language, in English when the language has no texts yet', () => {
    expect(snyggt && phraseText(snyggt, 'ro')).toBe('Frumos!');
    expect(snyggt && phraseText(snyggt, 'sv')).toBe('Snyggt!');
    expect(snyggt && phraseText(snyggt, 'qq')).toBe('Nice one!');
  });

  it('takes the texts of a language file and insists on every phrase', () => {
    const data = { qq: { snyggt: 'Ωραία!' }, zz: { snyggt: 'Zz!' } };
    expect(extraPhraseTexts('snyggt', data)).toEqual({ qq: 'Ωραία!', zz: 'Zz!' });
    expect(extraPhraseTexts('snyggt', {})).toEqual({});
    expect(() => extraPhraseTexts('tack', data)).toThrow('phrases/qq.json: no text for "tack"');
    expect(() => extraPhraseTexts('tack', { qq: { tack: '' } })).toThrow(/no text/);
    expect(() => extraPhraseTexts('tack', { qq: null })).toThrow(/no text/);
  });
});
