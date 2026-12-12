// Poland (BJ-427, BJ-428): the dictionaries, their licences, the profanity list and the library.
import { alphabet, normalize } from '@bokstavsjakt/game-core';
import {
  CATEGORY_THEMES,
  CONTENT_LANGS,
  LICENCES,
  containsProfanity,
  defaultCategoryIds,
  dictionaryTypes,
  getCategoryLibrary,
  getSeasonalSets,
  labelIn,
  getDictionary,
  isKnownWord,
  licenceLabel,
  type DictionaryType,
} from '../src';

describe('Polish dictionaries (BJ-427)', () => {
  it('ship the classic types plus Polish cities, voivodeships and rivers', () => {
    expect(dictionaryTypes('pl')).toEqual(
      expect.arrayContaining([
        'stad',
        'polsk-ort',
        'wojewodztwo',
        'land',
        'huvudstad',
        'rzeka',
        'djur',
        'vaxt',
        'fornamn',
        'yrke',
      ]),
    );
    // Not built for Poland: no source with 40 good entries (OQ-214).
    for (const dict of ['fordon', 'trad', 'blomma', 'krydda', 'vatten']) {
      expect(dictionaryTypes('pl')).not.toContain(dict);
    }
    expect(dictionaryTypes('sv')).not.toContain('wojewodztwo');
  });

  it.each<[DictionaryType, string, boolean]>([
    ['stad', 'Kraków', true],
    ['stad', 'krakow', true],
    ['stad', 'Łódź', true],
    ['stad', 'Londyn', true],
    ['stad', 'Paryż', true],
    ['stad', 'Abu Zabi', true],
    ['polsk-ort', 'Bielsko-Biała', true],
    ['polsk-ort', 'Londyn', false],
    ['wojewodztwo', 'Małopolskie', true],
    ['wojewodztwo', 'Śląskie', true],
    ['land', 'Polska', true],
    ['land', 'Niemcy', true],
    ['land', 'Wyspy Świętego Tomasza i Książęca', true],
    ['huvudstad', 'Warszawa', true],
    ['huvudstad', 'La Paz', true],
    ['huvudstad', 'Sucre', true],
    ['rzeka', 'Wisła', true],
    ['rzeka', 'Odra', true],
    ['rzeka', 'Amazonka', true],
    ['djur', 'Żyrafa', true],
    ['djur', 'Lew', true],
    ['djur', 'Karp', true],
    ['fagel', 'Bocian biały', true],
    ['fisk', 'Sandacz', true],
    ['insekt', 'Biedronka', true],
    ['frukt', 'Jabłko', true],
    ['gronsak', 'Ogórek', true],
    ['dryck', 'Herbata', true],
    ['klader', 'Spodnie', true],
    ['kroppsdel', 'Łokieć', true],
    ['instrument', 'Akordeon', true],
    ['farg', 'Czerwony', true],
    ['fornamn', 'Zofia', true],
    ['fornamn', 'Jan', true],
    ['yrke', 'Lekarz', true],
    ['yrke', 'Nauczyciel', true],
    ['yrke', 'Księgowy', true],
  ])('%s knows %s: %s', (dict, answer, known) => {
    expect(isKnownWord('pl', dict, answer)).toBe(known);
  });

  it('credit their sources: official licences for the registers, CC BY-SA where Wiktionary or KSNG feed in', () => {
    expect(getDictionary('pl', 'polsk-ort').meta.licence).toBe('LicenseRef-GUS-TERYT');
    expect(getDictionary('pl', 'wojewodztwo').meta.licence).toBe('LicenseRef-GUS-TERYT');
    expect(getDictionary('pl', 'rzeka').meta.licence).toBe('LicenseRef-GUGiK-PRNG');
    expect(getDictionary('pl', 'land').meta.licence).toBe('CC-BY-SA-4.0');
    expect(getDictionary('pl', 'fornamn').meta.licence).toBe('CC0-1.0');
    expect(getDictionary('pl', 'yrke').meta.licence).toBe('CC-BY-SA-4.0');
    expect(getDictionary('pl', 'yrke').meta.source).toContain('ESCO');
    expect(licenceLabel('LicenseRef-GUGiK-PRNG', LICENCES)).toContain('GUGiK');
    expect(LICENCES.definition('LicenseRef-PL-Legislation')?.mergesLike).toBe('CC0-1.0');
  });
});

describe('Polish profanity list (BJ-427, OQ-216)', () => {
  it.each(['kurwa', 'Wkurwiony', 'zajebisty', 'spierdalaj', 'chuj', 'pizda', 'cipa', 'skurwysyn'])(
    'blocks %s',
    (word) => {
      expect(containsProfanity(word, 'pl')).toBe(true);
    },
  );

  it.each(['dupa', 'suka', 'pedał', 'cioteczna', 'Ciprian', 'Jebramki', 'Kurów', 'Pieprz'])(
    'lets %s through',
    (word) => {
      expect(containsProfanity(word, 'pl')).toBe(false);
    },
  );
});

describe('the Polish category library (BJ-428)', () => {
  const library = getCategoryLibrary('pl');
  const letters = new Set(alphabet('pl'));

  it('has at least 60 categories with stable <theme>.<slug> ids in every MVP theme', () => {
    expect(library.length).toBeGreaterThanOrEqual(60);
    const ids = library.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of library) {
      expect(c.id).toMatch(new RegExp(`^${c.theme}\\.[a-z0-9]+(?:-[a-z0-9]+)*$`));
    }
    const mvp = CATEGORY_THEMES.filter((t) => t.phase === 'mvp').map((t) => t.id);
    for (const theme of mvp) {
      expect([theme, library.filter((c) => c.theme === theme).length >= 5]).toEqual([theme, true]);
    }
  });

  it('starts new Polish rooms with 8 classic categories, Rzeka instead of a lake', () => {
    expect(defaultCategoryIds('pl')).toEqual([
      'klassiker.panstwo',
      'klassiker.miasto',
      'klassiker.imie',
      'klassiker.zwierze',
      'klassiker.roslina',
      'klassiker.rzecz',
      'klassiker.zawod',
      'klassiker.rzeka',
    ]);
  });

  it('has clean names of 2–30 chars in pl and en, unique per language, in the Polish alphabet', () => {
    for (const lang of ['pl', 'en'] as const) {
      const names = library.map((c) => labelIn(c.name, lang).toLocaleLowerCase(lang));
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    }
    for (const c of library) {
      const pl = labelIn(c.name, 'pl');
      expect([c.id, pl.length >= 2 && pl.length <= 30]).toEqual([c.id, true]);
      expect(containsProfanity(pl, 'pl')).toBe(false);
      const n = normalize(pl, 'pl');
      for (const ch of n.replace(/[\s,'-]/g, '')) {
        expect([c.id, ch, letters.has(ch.toLocaleUpperCase('pl'))]).toEqual([c.id, ch, true]);
      }
    }
    expect(library.some((c) => /[ąćęłńóśźż]/i.test(labelIn(c.name, 'pl')))).toBe(true);
  });

  it('links Polish dictionaries and is mostly family-safe', () => {
    for (const c of library) if (c.dict) expect(dictionaryTypes('pl')).toContain(c.dict);
    expect(library.filter((c) => c.dict).length).toBeGreaterThanOrEqual(20);
    expect(library.filter((c) => c.familySafe).length / library.length).toBeGreaterThan(0.95);
  });

  it('has the four Polish seasonal sets, with ids unique across countries', () => {
    const sets = getSeasonalSets('pl');
    expect(sets.map((s) => s.id)).toEqual([
      'pl_wielkanoc',
      'pl_niepodleglosc',
      'pl_andrzejki',
      'pl_wigilia',
    ]);
    const others = CONTENT_LANGS.filter((l) => l !== 'pl').flatMap((l) =>
      getSeasonalSets(l).map((s) => s.id),
    );
    for (const s of sets) {
      expect(others).not.toContain(s.id);
      expect(s.categories.length).toBeGreaterThanOrEqual(8);
      for (const c of s.categories) if (c.dict) expect(dictionaryTypes('pl')).toContain(c.dict);
    }
  });
});
