import { alphabet, normalize } from '@bokstavsjakt/game-core';
import {
  CATEGORY_THEMES,
  DEFAULT_CATEGORY_IDS,
  RO_CATEGORY_THEMES,
  RO_DEFAULT_CATEGORY_IDS,
  containsProfanity,
  defaultCategoryIds,
  dictionaryTypes,
  getCategoryLibrary,
  getRomanianCategory,
  getRomanianCategoryLibrary,
} from '../src';

const library = getRomanianCategoryLibrary();
const letters = new Set(alphabet('ro'));

describe('Romanian category library (BJ-290)', () => {
  it('has at least 60 categories with stable <theme>.<slug> ids', () => {
    expect(library.length).toBeGreaterThanOrEqual(60);
    const ids = library.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of library) {
      expect(c.id).toMatch(new RegExp(`^${c.theme}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
    }
  });

  it('covers every MVP theme with at least 5 categories and names the themes in Romanian', () => {
    const mvp = CATEGORY_THEMES.filter((t) => t.phase === 'mvp').map((t) => t.id);
    expect(RO_CATEGORY_THEMES.map((t) => t.id)).toEqual(mvp);
    for (const theme of RO_CATEGORY_THEMES) {
      expect(library.filter((c) => c.theme === theme.id).length).toBeGreaterThanOrEqual(5);
      expect(theme.name.ro.length).toBeGreaterThan(2);
    }
    expect(library.every((c) => mvp.includes(c.theme))).toBe(true);
  });

  it('starts new Romanian rooms with 8 classic categories', () => {
    expect(RO_DEFAULT_CATEGORY_IDS).toHaveLength(8);
    for (const id of RO_DEFAULT_CATEGORY_IDS) {
      expect(getRomanianCategory(id)?.theme).toBe('klassiker');
    }
    expect(getRomanianCategory('klassiker.okand')).toBeUndefined();
  });

  it('has names of 2–30 chars in ro and en, unique per language', () => {
    for (const lang of ['ro', 'en'] as const) {
      const names = library.map((c) => c.name[lang].toLocaleLowerCase(lang));
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
      for (const c of library) {
        expect(c.name[lang].length).toBeGreaterThanOrEqual(2);
        expect(c.name[lang].length).toBeLessThanOrEqual(30);
      }
    }
  });

  it('writes ș and ț with comma below, never the cedilla forms (OQ-38)', () => {
    const cedilla = /[ŞşŢţ]/;
    for (const c of library) expect([c.id, cedilla.test(c.name.ro)]).toEqual([c.id, false]);
    for (const t of RO_CATEGORY_THEMES) expect(cedilla.test(t.name.ro)).toBe(false);
    expect(library.some((c) => /[ăâîșț]/i.test(c.name.ro))).toBe(true);
  });

  it('only uses letters of the Romanian alphabet, and names survive normalisation', () => {
    for (const c of library) {
      const n = normalize(c.name.ro, 'ro');
      expect(normalize(n, 'ro')).toBe(n);
      const firstLetter = n.charAt(0).toLocaleUpperCase('ro');
      expect([c.id, letters.has(firstLetter)]).toEqual([c.id, true]);
      for (const ch of n.replace(/[\s,'-]/g, '')) {
        expect([c.id, ch, letters.has(ch.toLocaleUpperCase('ro'))]).toEqual([c.id, ch, true]);
      }
    }
  });

  it('is clean, mostly family-safe and links Romanian dictionaries (BJ-355)', () => {
    for (const c of library) {
      expect(containsProfanity(c.name.ro, 'ro')).toBe(false);
      expect(containsProfanity(c.name.en, 'sv')).toBe(false);
      if (c.dict) expect(dictionaryTypes('ro')).toContain(c.dict);
    }
    expect(library.filter((c) => c.dict).length).toBeGreaterThanOrEqual(25);
    expect(getCategoryLibrary('ro').map((c) => [c.id, c.name.ro, c.dict])).toEqual(
      library.map((c) => [c.id, c.name.ro, c.dict]),
    );
    expect(defaultCategoryIds('ro')).toEqual(RO_DEFAULT_CATEGORY_IDS);
    expect(defaultCategoryIds('sv')).toEqual(DEFAULT_CATEGORY_IDS);
    const safe = library.filter((c) => c.familySafe).length;
    expect(safe / library.length).toBeGreaterThan(0.95);
    expect(Object.isFrozen(library)).toBe(true);
  });
});
