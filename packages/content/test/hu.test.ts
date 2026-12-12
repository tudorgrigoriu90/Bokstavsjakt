import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { alphabet, normalize } from '@bokstavsjakt/game-core';
import {
  CATEGORY_THEMES,
  LICENCE_ENTRIES,
  PROFANITY_LISTS,
  activeSeasonalSets,
  containsProfanity,
  countryThemes,
  defaultCategoryIds,
  dictionaryTypes,
  getCategory,
  getCategoryLibrary,
  getDictionary,
  getPacks,
  getSeasonalSet,
  getSeasonalSets,
  isKnownWord,
  isSeasonActive,
  labelIn,
  skeletons,
  termPattern,
  type SeasonalSet,
} from '../src';

describe('Hungarian dictionaries (BJ-439)', () => {
  it.each([
    ['ungersk-ort', 'Budapest'],
    ['ungersk-ort', 'Győr'],
    ['ungersk-ort', 'gyor'],
    ['ungersk-ort', 'Hódmezővásárhely'],
    ['ungersk-ort', 'Ócsa'],
    ['stad', 'Debrecen'],
    ['stad', 'Bécs'],
    ['stad', 'Párizs'],
    ['varmegye', 'Pest'],
    ['varmegye', 'Bács-Kiskun vármegye'],
    ['varmegye', 'Zala megye'],
    ['land', 'Németország'],
    ['land', 'Ausztria'],
    ['huvudstad', 'Budapest'],
    ['huvudstad', 'Bécs'],
    ['vatten', 'Duna'],
    ['vatten', 'Tisza'],
    ['vatten', 'Balaton'],
    ['vatten', 'Zagyva'],
    ['pojknamn', 'László'],
    ['pojknamn', 'Bence'],
    ['flicknamn', 'Zsófia'],
    ['flicknamn', 'Hanna'],
    ['fornamn', 'Ödön'],
    ['fornamn', 'Réka'],
    ['djur', 'farkas'],
    ['djur', 'róka'],
    ['djur', 'gólya'],
    ['fagel', 'fehér gólya'],
    ['fisk', 'harcsa'],
    ['insekt', 'szarvasbogár'],
    ['vaxt', 'tölgy'],
    ['yrke', 'asztalos'],
    ['yrke', 'tanár'],
    ['yrke', 'ápoló'],
  ] as const)('%s knows %s', (dict, word) => {
    expect(isKnownWord('hu', dict, word)).toBe(true);
  });

  it('keeps boys’ and girls’ names apart, and both in the first names', () => {
    expect(isKnownWord('hu', 'pojknamn', 'Zsófia')).toBe(false);
    expect(isKnownWord('hu', 'flicknamn', 'László')).toBe(false);
    expect(getDictionary('hu', 'pojknamn').entries.length).toBeGreaterThan(1900);
    expect(getDictionary('hu', 'flicknamn').entries.length).toBeGreaterThan(2500);
    expect(getDictionary('hu', 'ungersk-ort').entries.length).toBeGreaterThan(3000);
  });

  it('ships no dictionary for a category with fewer than 40 good entries (OQ-244)', () => {
    for (const dict of dictionaryTypes('hu')) {
      expect([dict, getDictionary('hu', dict).entries.length >= 40]).toEqual([dict, true]);
    }
  });

  it('credits legislation as not protected by copyright', () => {
    const names = getDictionary('hu', 'pojknamn');
    expect(names.meta.licence).toBe('LicenseRef-HU-Legislation');
    const entry = LICENCE_ENTRIES.find((e) => e.licence === 'LicenseRef-HU-Legislation');
    expect(entry?.source).toMatch(/Szjt\. 1\. § \(4\)/);
  });
});

describe('Hungarian profanity list (BJ-439, OQ-247)', () => {
  const list = PROFANITY_LISTS.hu;
  const ldnoobw = readFileSync(join(__dirname, '..', 'profanity', 'hu.ldnoobw.txt'), 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '' && !l.startsWith('#'));

  // Ordinary words of Hungarian lists (Boer, dormouse, face, the village Szár) are not terms.
  const ordinary = ['búr', 'búrok', 'pele', 'pelék', 'pofa', 'szar'];

  it('has every other LDNOOBW term, with ö also written as o (the skeleton keeps ö, OQ-203)', () => {
    const terms = new Set(list.terms.map((t) => t.term));
    for (const word of ldnoobw.filter((w) => !ordinary.includes(w))) {
      expect(terms.has(skeletons(word)[0] as string)).toBe(true);
      expect(terms.has(skeletons(word.replace(/ö/gu, 'o'))[0] as string)).toBe(true);
    }
    expect(list.meta.licence).toBe('CC-BY-4.0');
    // CC BY: the licence screen credits LDNOOBW and says what was changed.
    const entry = LICENCE_ENTRIES.find((e) => e.id === 'content.profanity.hu');
    expect(entry?.obligations).toMatch(/^Credit: LDNOOBW .*CC BY 4\.0.*Changed:/);
  });

  it('uses a prefix only where it matches no entry of a Hungarian dictionary', () => {
    const tokens = new Set(
      dictionaryTypes('hu').flatMap((d) =>
        getDictionary('hu', d).entries.flatMap((e) => e.split(/[\s\-–/]+/u)),
      ),
    );
    for (const t of list.terms.filter((x) => x.mode === 'prefix')) {
      const pattern = new RegExp(termPattern(t.term, 'prefix'), 'u');
      expect([t.term, [...tokens].filter((tok) => pattern.test(tok))]).toEqual([t.term, []]);
    }
  });

  it('blocks obscenities in Hungarian rooms, with or without accents', () => {
    for (const text of ['kurva', 'kurvák', 'Csöcs', 'csocs', 'baszik', 'geci']) {
      expect([text, containsProfanity(text, 'hu')]).toEqual([text, true]);
    }
  });

  it('lets through dictionary words that look like a term (native review: OQ-247)', () => {
    for (const word of [...list.allow, ...ordinary, 'Szár', 'bürök', 'erdei pele']) {
      expect([word, containsProfanity(word, 'hu')]).toEqual([word, false]);
    }
    expect(containsProfanity('Szép napot', 'hu')).toBe(false);
  });
});

describe('Hungarian category library (BJ-440)', () => {
  const library = getCategoryLibrary('hu');
  const letters = new Set(alphabet('hu'));

  it('has at least 60 categories in every MVP theme, named in Hungarian', () => {
    expect(library.length).toBeGreaterThanOrEqual(60);
    const mvp = CATEGORY_THEMES.filter((t) => t.phase === 'mvp').map((t) => t.id);
    for (const theme of mvp) {
      expect([theme, library.filter((c) => c.theme === theme).length >= 5]).toEqual([theme, true]);
    }
    expect(library.every((c) => mvp.includes(c.theme))).toBe(true);
    expect(countryThemes('hu').find((t) => t.id === 'sverige')?.name.hu).toBe('Magyarország');
  });

  it('starts new rooms with the traditional Ország, Város, Fiú, Lány, Állat, Növény, Tárgy and Foglalkozás', () => {
    expect(defaultCategoryIds('hu').map((id) => getCategory('hu', id)?.name.hu)).toEqual([
      'Ország',
      'Város',
      'Fiú',
      'Lány',
      'Állat',
      'Növény',
      'Tárgy',
      'Foglalkozás',
    ]);
    expect(getCategory('hu', 'klassiker.fiu')?.dict).toBe('pojknamn');
    expect(getCategory('hu', 'klassiker.lany')?.dict).toBe('flicknamn');
    expect(getCategory('hu', 'klassiker.targy')?.dict).toBeNull();
    expect(getCategory('hu', 'sverige.varmegye')?.name.hu).toBe('Vármegye');
    expect(getCategory('hu', 'sverige.varmegye')?.dict).toBe('varmegye');
  });

  it('has names of 2–30 characters in hu and en, unique with the seasonal categories', () => {
    const seasonal = getSeasonalSets('hu').flatMap((s) => s.categories);
    for (const lang of ['hu', 'en'] as const) {
      const names = [...library, ...seasonal].map((c) =>
        labelIn(c.name, lang).toLocaleLowerCase(lang),
      );
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
      for (const n of names) expect([n, n.length >= 2 && n.length <= 30]).toEqual([n, true]);
    }
  });

  it('starts every name with a letter of the Hungarian alphabet, and names survive normalisation', () => {
    for (const c of library) {
      const n = normalize(labelIn(c.name, 'hu'), 'hu');
      expect(normalize(n, 'hu')).toBe(n);
      expect([c.id, letters.has(n.charAt(0).toLocaleUpperCase('hu'))]).toEqual([c.id, true]);
    }
  });

  it('is clean, mostly family-safe and links Hungarian dictionaries', () => {
    for (const c of library) {
      expect([c.id, containsProfanity(labelIn(c.name, 'hu'), 'hu')]).toEqual([c.id, false]);
      expect([c.id, containsProfanity(c.name.en, 'sv')]).toEqual([c.id, false]);
    }
    const linked = new Set(library.flatMap((c) => (c.dict === null ? [] : [c.dict])));
    expect(linked.size).toBeGreaterThanOrEqual(25);
    expect(library.filter((c) => c.familySafe).length / library.length).toBeGreaterThan(0.95);
  });
});

describe('Hungarian seasonal sets (BJ-440)', () => {
  const sets = getSeasonalSets('hu');
  const set = (id: string): SeasonalSet => {
    const s = getSeasonalSet('hu', id);
    if (!s) throw new Error(`missing set ${id}`);
    return s;
  };
  const day = (month: number, d: number) => ({ month, day: d });

  it('has Március 15., Húsvét, Augusztus 20., Október 23. and Karácsony', () => {
    expect(sets.map((s) => [s.id, labelIn(s.name, 'hu'), s.window])).toEqual([
      ['hu_marcius15', 'Március 15.', { from: day(3, 8), to: day(3, 16) }],
      // Fixed window over every Western Easter: Good Friday 20 March to Easter Monday 26 April.
      ['hu_husvet', 'Húsvét', { from: day(3, 20), to: day(4, 27) }],
      ['hu_augusztus20', 'Augusztus 20.', { from: day(8, 13), to: day(8, 21) }],
      ['hu_oktober23', 'Október 23.', { from: day(10, 16), to: day(10, 24) }],
      ['hu_karacsony', 'Karácsony', { from: day(12, 6), to: day(1, 6) }],
    ]);
    // A day of remembrance: no folk ornaments.
    expect(set('hu_oktober23').folkOrnaments).toBe(false);
  });

  it('has 8 clean categories per set with Hungarian and English names', () => {
    for (const s of sets) {
      expect(s.categories).toHaveLength(8);
      const description = labelIn(s.description, 'hu');
      expect(description.length).toBeGreaterThan(20);
      expect(description.length).toBeLessThanOrEqual(120);
      expect(containsProfanity(description, 'hu')).toBe(false);
      for (const c of s.categories) {
        expect(c.id).toMatch(new RegExp(`^${s.id}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
        expect([c.id, containsProfanity(labelIn(c.name, 'hu'), 'hu')]).toEqual([c.id, false]);
      }
    }
  });

  it('follows the Budapest calendar (the same hours as Stockholm)', () => {
    const husvet = set('hu_husvet');
    // Midnight Budapest = 23:00 UTC in winter (CET), 22:00 UTC in summer (CEST).
    expect(isSeasonActive(husvet, new Date('2026-03-19T22:59:59Z'))).toBe(false);
    expect(isSeasonActive(husvet, new Date('2026-03-19T23:00:00Z'))).toBe(true);
    expect(isSeasonActive(husvet, new Date('2026-04-27T21:59:59Z'))).toBe(true);
    expect(isSeasonActive(husvet, new Date('2026-04-27T22:00:00Z'))).toBe(false);
    const karacsony = set('hu_karacsony');
    expect(isSeasonActive(karacsony, new Date('2027-01-06T22:59:59Z'))).toBe(true);
    expect(isSeasonActive(karacsony, new Date('2027-01-06T23:00:00Z'))).toBe(false);
    expect(activeSeasonalSets('hu', new Date('2026-12-24T12:00:00Z')).map((s) => s.id)).toEqual([
      'hu_karacsony',
    ]);
  });

  it('launches with no paid packs (OQ-70)', () => {
    expect(getPacks('hu')).toEqual([]);
  });
});
