import {
  DICTIONARY_TYPES,
  containsProfanity,
  getCategoryLibrary,
  getDictionary,
  getPacks,
  getSchoolPack,
  getSchoolPacks,
  getSeasonalSets,
  isKnownWord,
  labelIn,
} from '../src';
import type { DictionaryType } from '../src';

const school = getSchoolPacks('sv');

describe('school-safe packs (BJ-286)', () => {
  it('has the four FR-151 packs', () => {
    expect(school.map((p) => [p.id, p.name.sv])).toEqual([
      ['skola_geografi', 'Geografi'],
      ['skola_no', 'NO – natur och teknik'],
      ['skola_so', 'SO – samhälle och historia'],
      ['skola_engelska', 'Engelska ord'],
    ]);
  });

  it('uses ids that collide with no pack or seasonal set', () => {
    const taken = new Set([
      ...getPacks('sv').map((p) => p.id),
      ...getSeasonalSets('sv').map((s) => s.id),
    ]);
    for (const p of school) {
      expect(p.id).toMatch(/^[a-z0-9_]+$/);
      expect(taken.has(p.id)).toBe(false);
    }
  });

  it('gives each pack 6–12 family-safe categories, each backed by a dictionary (AC3)', () => {
    for (const p of school) {
      expect(p.categories.length).toBeGreaterThanOrEqual(6);
      expect(p.categories.length).toBeLessThanOrEqual(12);
      for (const c of p.categories) {
        expect(c.id).toMatch(new RegExp(`^${p.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
        expect(c.pack).toBe(p.id);
        expect(c.familySafe).toBe(true);
        expect(DICTIONARY_TYPES).toContain(c.dict);
        expect(getDictionary('sv', c.dict).entries.length).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('has clean names and descriptions, unique across every category source', () => {
    for (const lang of ['sv', 'en'] as const) {
      const names = [
        ...getCategoryLibrary('sv').map((c) => labelIn(c.name, lang)),
        ...getPacks('sv').flatMap((p) => p.categories.map((c) => labelIn(c.name, lang))),
        ...getSeasonalSets('sv').flatMap((s) => s.categories.map((c) => labelIn(c.name, lang))),
        ...school.flatMap((p) => p.categories.map((c) => labelIn(c.name, lang))),
      ].map((n) => n.toLocaleLowerCase(lang));
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
      for (const p of school) {
        expect(labelIn(p.description, lang).length).toBeGreaterThan(20);
        expect(labelIn(p.description, lang).length).toBeLessThanOrEqual(120);
        expect(containsProfanity(labelIn(p.name, lang), 'sv')).toBe(false);
        expect(containsProfanity(labelIn(p.description, lang), 'sv')).toBe(false);
        for (const c of p.categories) {
          expect(labelIn(c.name, lang).length).toBeLessThanOrEqual(30);
          expect(containsProfanity(labelIn(c.name, lang), 'sv')).toBe(false);
        }
      }
    }
  });

  it('has dictionaries whose every entry passes the profanity filter (AC3)', () => {
    const dicts = new Set<DictionaryType>(school.flatMap((p) => p.categories.map((c) => c.dict)));
    for (const dict of dicts) {
      const flagged = getDictionary('sv', dict).entries.filter((e) => containsProfanity(e, 'sv'));
      expect([dict, flagged]).toEqual([dict, []]);
    }
  });

  it.each([
    ['religion', 'Buddhism'],
    ['svensk-monark', 'Gustav Vasa'],
    ['valuta', 'Krona'],
    ['varldsdel-hav', 'Afrika'],
    ['engelskt-djur', 'Elephant'],
    ['engelsk-farg', 'Purple'],
    ['engelsk-mat', 'Pancake'],
    ['engelsk-kroppsdel', 'Elbow'],
    ['engelskt-yrke', 'Teacher'],
    ['engelskt-kladesplagg', 'Sweater'],
  ] as const)('the %s dictionary knows "%s"', (dict, word) => {
    expect(isKnownWord('sv', dict, word)).toBe(true);
  });

  it('accepts English answers with the article the', () => {
    expect(isKnownWord('sv', 'engelskt-djur', 'the elephant')).toBe(true);
  });

  it('finds packs by id', () => {
    expect(getSchoolPack('sv', 'skola_no')?.name.en).toBe('Science and technology');
    expect(getSchoolPack('sv', 'skola_okand')).toBeUndefined();
    expect(Object.isFrozen(school)).toBe(true);
  });
});
