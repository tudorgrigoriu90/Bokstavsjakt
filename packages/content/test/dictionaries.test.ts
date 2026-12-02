import {
  DICTIONARY_FORMAT,
  DICTIONARY_TYPES,
  dictionaryLicenceEntries,
  LICENCE_ENTRIES,
  containsProfanity,
  getDictionary,
  isKnownWord,
  parseDictionaryBundle,
} from '../src';

describe('bundled dictionaries', () => {
  it.each(DICTIONARY_TYPES.map((d) => [d]))('sv/%s loads, is sorted, unique and clean', (dict) => {
    const b = getDictionary('sv', dict);
    expect(b.meta.count).toBe(b.entries.length);
    expect(b.entries.length).toBeGreaterThan(0);
    const sorted = [...b.entries].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    expect(b.entries).toEqual(sorted);
    expect(new Set(b.entries).size).toBe(b.entries.length);
    for (const e of b.entries) expect(containsProfanity(e, 'sv')).toBe(false);
  });

  it('records a CC0 licence for every bundle and lists it in the licence data', () => {
    for (const dict of DICTIONARY_TYPES) {
      expect(getDictionary('sv', dict).meta.licence).toBe('CC0-1.0');
      expect(LICENCE_ENTRIES.find((e) => e.id === `dict.sv.${dict}`)?.kind).toBe('dictionary');
    }
  });

  it('exposes the format and one licence entry per type', () => {
    expect(DICTIONARY_FORMAT).toBe(1);
    expect(dictionaryLicenceEntries('sv')).toHaveLength(DICTIONARY_TYPES.length);
  });

  it('caches parsed bundles', () => {
    expect(getDictionary('sv', 'land')).toBe(getDictionary('sv', 'land'));
  });
});

describe('isKnownWord', () => {
  it.each([
    ['stad', 'Malmö', true],
    ['stad', '  MALMÖ ', true],
    ['stad', 'Malmo', false],
    ['stad', 'Köpenhamn', true],
    ['stad', 'Zürich', true],
    ['svensk-ort', 'Åre', true],
    ['land', 'Sverige', true],
    ['land', 'Atlantis', false],
    ['djur', 'en älg', true],
    ['djur', 'Ål', true],
    ['djur', 'Al', false],
    ['vaxt', 'Blåbär', true],
    ['fornamn', 'Åsa', true],
    ['kommun', 'Upplands-Bro', true],
    ['grundamne', 'Väte', true],
    ['yrke', '', false],
    ['yrke', '!!!', false],
  ] as const)('%s: %p → %p', (dict, answer, expected) => {
    expect(isKnownWord('sv', dict, answer)).toBe(expected);
  });
});

describe('parseDictionaryBundle', () => {
  const valid = {
    format: 1,
    lang: 'sv',
    dict: 'land',
    version: '0123456789ab',
    meta: { source: 'x', licence: 'CC0-1.0', url: null, retrieved: '2026-12-02', count: 1 },
    entries: ['sverige'],
  };

  it('accepts a valid bundle', () => {
    expect(parseDictionaryBundle(valid, 'sv', 'land').entries).toEqual(['sverige']);
  });

  it.each([
    ['not an object', null, /object/],
    ['unknown format', { ...valid, format: 2 }, /format/],
    ['wrong lang', { ...valid, lang: 'ro' }, /mismatch/],
    ['wrong dict', { ...valid, dict: 'stad' }, /mismatch/],
    ['bad version', { ...valid, version: 'v1' }, /version/],
    ['version not a string', { ...valid, version: 1 }, /version/],
    ['entries not an array', { ...valid, entries: 'sverige' }, /entries/],
    ['non-string entry', { ...valid, entries: [1] }, /entries/],
    ['count mismatch', { ...valid, entries: ['a', 'b'] }, /count/],
    ['bad licence', { ...valid, meta: { ...valid.meta, licence: 'GPL-3.0' } }, /allow-list/],
  ])('rejects %s', (_name, data, message) => {
    expect(() => parseDictionaryBundle(data, 'sv', 'land')).toThrow(message);
  });
});
