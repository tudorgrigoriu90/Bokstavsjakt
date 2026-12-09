import {
  CATEGORY_THEMES,
  DEFAULT_CATEGORY_IDS,
  DICTIONARY_TYPES,
  getCategory,
  getCategoryLibrary,
  getPacks,
  getSchoolPacks,
  isDictionaryType,
  randomCategories,
  type Category,
  dictionaryTypes,
  labelIn,
} from '../src';

const library = getCategoryLibrary('sv');

/** Deterministic PRNG (mulberry32) so random picks are reproducible in tests. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Swedish category library (BJ-200)', () => {
  it('has at least 120 categories, and at least 120 outside the v2 school theme', () => {
    expect(library.length).toBeGreaterThanOrEqual(120);
    expect(library.filter((c) => c.theme !== 'skola').length).toBeGreaterThanOrEqual(120);
  });

  it('covers every §10.2 theme with at least 8 categories', () => {
    for (const theme of CATEGORY_THEMES) {
      expect(library.filter((c) => c.theme === theme.id).length).toBeGreaterThanOrEqual(8);
    }
  });

  it('marks only the school theme as v2', () => {
    for (const theme of CATEGORY_THEMES) {
      expect(theme.phase).toBe(theme.id === 'skola' ? 'v2' : 'mvp');
    }
  });

  it('uses stable ids of the form <theme>.<slug>', () => {
    for (const c of library) {
      expect(c.id).toMatch(/^[a-z]+\.[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(c.id.split('.')[0]).toBe(c.theme);
    }
    expect(new Set(library.map((c) => c.id)).size).toBe(library.length);
  });

  it.each(['sv', 'en'] as const)('has %s names of 2–30 characters, trimmed, unique', (lang) => {
    const seen = new Set<string>();
    for (const c of library) {
      const name = labelIn(c.name, lang);
      expect(name.trim()).toBe(name);
      expect(name).not.toMatch(/\s{2}/);
      expect([...name].length).toBeGreaterThanOrEqual(2);
      expect([...name].length).toBeLessThanOrEqual(30);
      const key = name.toLocaleLowerCase(lang === 'sv' ? 'sv-SE' : 'en');
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('references only known dictionary types', () => {
    for (const c of library) {
      if (c.dict !== null) expect(DICTIONARY_TYPES).toContain(c.dict);
    }
  });

  it('uses every dictionary type from at least one library, pack or school category', () => {
    const used = new Set<string | null>([
      ...library.map((c) => c.dict),
      ...getPacks('sv').flatMap((p) => p.categories.map((c) => c.dict)),
      ...getSchoolPacks('sv').flatMap((p) => p.categories.map((c) => c.dict)),
    ]);
    for (const dict of dictionaryTypes('sv')) expect(used.has(dict)).toBe(true);
  });

  it('has mostly family-safe categories', () => {
    const safe = library.filter((c) => c.familySafe).length;
    expect(safe / library.length).toBeGreaterThan(0.95);
  });

  it('is frozen so callers cannot mutate shared data', () => {
    expect(Object.isFrozen(library)).toBe(true);
    expect(Object.isFrozen(library[0])).toBe(true);
    expect(Object.isFrozen(library[0]?.name)).toBe(true);
  });
});

describe('isDictionaryType', () => {
  it('recognises known types only', () => {
    expect(isDictionaryType('stad')).toBe(true);
    expect(isDictionaryType('Stad')).toBe(false);
    expect(isDictionaryType('')).toBe(false);
  });
});

describe('DEFAULT_CATEGORY_IDS', () => {
  it('lists the 8 classics in order', () => {
    expect(DEFAULT_CATEGORY_IDS).toEqual([
      'klassiker.stad',
      'klassiker.land',
      'klassiker.flod-sjo',
      'klassiker.djur',
      'klassiker.vaxt',
      'klassiker.fornamn',
      'klassiker.yrke',
      'klassiker.sak',
    ]);
    for (const id of DEFAULT_CATEGORY_IDS) expect(getCategory('sv', id)?.theme).toBe('klassiker');
  });
});

describe('getCategory', () => {
  it('finds a category by id', () => {
    expect(getCategory('sv', 'klassiker.stad')).toMatchObject({
      name: { sv: 'Stad', en: 'City' },
      dict: 'stad',
    });
  });

  it('returns undefined for an unknown id', () => {
    expect(getCategory('sv', 'klassiker.nope')).toBeUndefined();
  });
});

describe('randomCategories', () => {
  it('returns n distinct MVP categories', () => {
    const picked = randomCategories(8, seeded(1));
    expect(picked).toHaveLength(8);
    expect(new Set(picked.map((c) => c.id)).size).toBe(8);
    expect(picked.every((c) => c.theme !== 'skola')).toBe(true);
  });

  it('is reproducible for the same rng seed and varies with the seed', () => {
    const ids = (seed: number): string[] => randomCategories(8, seeded(seed)).map((c) => c.id);
    expect(ids(42)).toEqual(ids(42));
    expect(ids(42)).not.toEqual(ids(43));
  });

  it('filters by theme and family safety', () => {
    const picked = randomCategories(5, seeded(7), { themes: ['natur'], familySafeOnly: true });
    expect(picked.every((c: Category) => c.theme === 'natur' && c.familySafe)).toBe(true);
  });

  it('can include v2 school categories when asked', () => {
    const all = randomCategories(library.length, seeded(3), { includeV2: true });
    expect(all).toHaveLength(library.length);
  });

  it('returns an empty list for n = 0', () => {
    expect(randomCategories(0, seeded(1))).toEqual([]);
  });

  it('tolerates an rng that returns values at the edges of [0, 1)', () => {
    expect(randomCategories(3, () => 0)).toHaveLength(3);
    expect(randomCategories(3, () => 0.9999999999)).toHaveLength(3);
  });

  it.each([-1, 1.5, Number.NaN, 10_000])('rejects n = %p', (n) => {
    expect(() => randomCategories(n, seeded(1))).toThrow(RangeError);
  });

  it('rejects an rng outside [0, 1)', () => {
    expect(() => randomCategories(2, () => 1)).toThrow(RangeError);
    expect(() => randomCategories(2, () => -0.1)).toThrow(RangeError);
  });
});

describe('labelIn', () => {
  it('reads the label in a language and falls back to English when it is missing', () => {
    expect(labelIn({ en: 'Beech', sv: 'Bok', ro: 'Fag' }, 'ro')).toBe('Fag');
    expect(labelIn({ en: 'Beech', ro: 'Fag' }, 'sv')).toBe('Beech');
    expect(labelIn({ en: 'Beech' }, 'en')).toBe('Beech');
  });
});
