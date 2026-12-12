import {
  CONTENT_LANGS,
  DICTIONARY_FORMAT,
  DICTIONARY_TYPES,
  dictionaryLicenceEntries,
  dictionaryTypes,
  LICENCE_ENTRIES,
  containsProfanity,
  getDictionary,
  isKnownWord,
  parseDictionaryBundle,
} from '../src';

const SHIPPED = CONTENT_LANGS.flatMap((lang) =>
  dictionaryTypes(lang).map((d) => [lang, d] as const),
);

describe('bundled dictionaries', () => {
  it.each(SHIPPED)('%s/%s loads, is sorted, unique and clean', (lang, dict) => {
    const b = getDictionary(lang, dict);
    expect(b.meta.count).toBe(b.entries.length);
    expect(b.entries.length).toBeGreaterThan(0);
    const sorted = [...b.entries].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    expect(b.entries).toEqual(sorted);
    expect(new Set(b.entries).size).toBe(b.entries.length);
    for (const e of b.entries) expect(containsProfanity(e, lang)).toBe(false);
  });

  it('records a CC0 licence for every Swedish and Romanian bundle (yrke: CC BY, ESCO) and lists every bundle in the licence data', () => {
    for (const [lang, dict] of SHIPPED) {
      // ESCO, BJ-414 (ro), BJ-420 (sv). Later countries ship official CC BY lists (cs: BJ-431);
      // their licences are checked by the bundle metadata validation.
      const expected = dict === 'yrke' ? 'CC-BY-4.0' : 'CC0-1.0';
      if (lang === 'sv' || lang === 'ro') {
        expect(getDictionary(lang, dict).meta.licence).toBe(expected);
      }
      expect(LICENCE_ENTRIES.find((e) => e.id === `dict.${lang}.${dict}`)?.kind).toBe('dictionary');
    }
  });

  it('ships every type in some language: Swedish all but the Romanian-only ones', () => {
    expect(DICTIONARY_FORMAT).toBe(1);
    expect(new Set(SHIPPED.map(([, d]) => d))).toEqual(new Set(DICTIONARY_TYPES));
    expect(dictionaryTypes('sv')).not.toContain('judet');
    expect(dictionaryTypes('ro')).toEqual(expect.arrayContaining(['stad', 'judet', 'rumansk-ort']));
    expect(dictionaryLicenceEntries('ro')).toHaveLength(dictionaryTypes('ro').length);
    // BJ-414: an attribution licence states how the credit is given.
    const yrke = dictionaryLicenceEntries('ro').find((e) => e.id === 'dict.ro.yrke');
    expect(yrke?.licence).toBe('CC-BY-4.0');
    expect(yrke?.url).toBe('https://esco.ec.europa.eu');
    expect(yrke?.obligations).toMatch(/ESCO.*European Union.*CC BY 4\.0.*filtered/s);
    // BJ-420: the Swedish occupations credit ESCO the same way.
    const svYrke = dictionaryLicenceEntries('sv').find((e) => e.id === 'dict.sv.yrke');
    expect(svYrke?.url).toBe('https://esco.ec.europa.eu');
    expect(svYrke?.obligations).toMatch(/ESCO.*European Union.*CC BY 4\.0.*filtered/s);
    for (const e of dictionaryLicenceEntries('sv')) {
      if (e.licence === 'CC0-1.0') expect(e.obligations).toBeUndefined();
    }
  });

  it('throws for a dictionary a language does not ship', () => {
    expect(() => getDictionary('sv', 'judet')).toThrow(/expected an object/);
  });

  it('caches parsed bundles', () => {
    expect(getDictionary('sv', 'land')).toBe(getDictionary('sv', 'land'));
  });
});

describe('isKnownWord in Romanian (BJ-355, OQ-69: diacritics optional)', () => {
  it.each([
    ['stad', 'Brașov', true],
    ['stad', 'brasov', true],
    ['stad', 'Iași', true],
    ['stad', 'Paris', true],
    ['rumansk-ort', 'Timișoara', true],
    ['judet', 'Maramureș', true],
    ['land', 'Suedia', true],
    ['land', 'Atlantida', false],
    ['djur', 'o vulpe', true],
    ['djur', 'urs', true],
    ['fornamn', 'Ștefan', true],
    ['trad', 'fag', true],
  ] as const)('%s: %s → %s', (dict, answer, known) => {
    expect(isKnownWord('ro', dict, answer)).toBe(known);
  });
});

describe('Romanian first names are modern (BJ-365)', () => {
  it.each([
    'Nicholas',
    'Nicolas',
    'Ianis',
    'Rareș',
    'Darius',
    'Matei',
    'David',
    'Luca',
    'Mark',
    'Noah',
    'Sofia',
    'Amelia',
    'Eva',
    'Daria',
    'Alexia',
    'Antonia',
    'Ilinca',
    'Maria',
    'Andrei',
  ])('knows %s', (name) => {
    expect(isKnownWord('ro', 'fornamn', name)).toBe(true);
  });

  it('is much larger than the first hand-made list', () => {
    // 337 hand-made names before BJ-365; BJ-408 drops Wikidata names with a single bearer.
    expect(getDictionary('ro', 'fornamn').entries.length).toBeGreaterThan(650);
  });

  it.each(['Júnior', 'Collins', 'Lee'])('drops the one-off Wikidata name %s (BJ-408)', (name) => {
    expect(isKnownWord('ro', 'fornamn', name)).toBe(false);
  });
});

describe('Swedish nature from Dyntaxa (BJ-421)', () => {
  it.each([
    ['fagel', 'tordmule'],
    ['fagel', 'blåmes'],
    ['fisk', 'gädda'],
    ['insekt', 'citronfjäril'],
    ['djur', 'älg'],
    ['djur', 'räv'],
    ['vaxt', 'maskros'],
    ['vaxt', 'grässyra'],
    ['svamp', 'kantarell'],
    ['svamp', 'älghornslav'],
  ] as const)('%s knows %s', (dict, word) => {
    expect(isKnownWord('sv', dict, word)).toBe(true);
  });

  it('covers the Swedish species, not only the first hand-made lists', () => {
    expect(getDictionary('sv', 'djur').entries.length).toBeGreaterThan(13000);
    expect(getDictionary('sv', 'vaxt').entries.length).toBeGreaterThan(11000);
    expect(getDictionary('sv', 'svamp').entries.length).toBeGreaterThan(6000);
    expect(isKnownWord('sv', 'fagel', 'svangås x kanadagås')).toBe(false);
  });
});

describe('Swedish occupations from ESCO (BJ-420)', () => {
  it.each([
    'läkare',
    'Sjuksköterska',
    'lärare',
    'omvärldsanalytiker',
    'skatteinspektör',
    'bioingenjör',
  ])('knows %s', (word) => {
    expect(isKnownWord('sv', 'yrke', word)).toBe(true);
  });

  it('is far larger than the first hand-made list', () => {
    expect(getDictionary('sv', 'yrke').entries.length).toBeGreaterThan(3500);
  });
});

describe('Swedish first names from SCB and Wikidata (BJ-419)', () => {
  it.each(['Anna', 'Märta', 'Örjan', 'Saga', 'Mohammed', 'Ebba', 'Alvin', 'Zlatan', 'Lars-Erik'])(
    'knows %s',
    (name) => {
      expect(isKnownWord('sv', 'fornamn', name)).toBe(true);
    },
  );

  it('covers the names thousands of Swedes carry, not only the first hand-made list', () => {
    expect(getDictionary('sv', 'fornamn').entries.length).toBeGreaterThan(5000);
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
    expect(parseDictionaryBundle(valid, 'sv', 'land')).not.toHaveProperty('display');
  });

  it('keeps the original spellings of a bundle that has them (BJ-425)', () => {
    const shown = { ...valid, display: { sverige: 'Sverigé' } };
    expect(parseDictionaryBundle(shown, 'sv', 'land').display).toEqual({ sverige: 'Sverigé' });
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
    ['display not an object', { ...valid, display: ['Sverige'] }, /display/],
    ['display of an unknown entry', { ...valid, display: { norge: 'Norge' } }, /display/],
    ['an empty display form', { ...valid, display: { sverige: '' } }, /display/],
    ['a display form that is not text', { ...valid, display: { sverige: 1 } }, /display/],
  ])('rejects %s', (_name, data, message) => {
    expect(() => parseDictionaryBundle(data, 'sv', 'land')).toThrow(message);
  });
});

describe('recorded Wikidata lists for places, waters, breeds, sports and colours (BJ-422)', () => {
  it.each([
    ['sv', 'stad', 'Sveg'],
    ['sv', 'svensk-ort', 'Loshult'],
    ['sv', 'stad', 'Pattaya'],
    ['sv', 'vatten', 'Abiskojaure'],
    ['sv', 'vatten', 'Brahmaputra'],
    ['sv', 'hundras', 'Leonberger'],
    ['sv', 'sport', 'bouldering'],
    ['sv', 'farg', 'mauve'],
    ['ro', 'stad', 'Lățunaș'],
    ['ro', 'rumansk-ort', 'Chinteni'],
    ['ro', 'stad', 'Novosibirsk'],
    ['ro', 'vatten', 'Sevan'],
    ['ro', 'vatten', 'Brahmaputra'],
    ['ro', 'djur', 'Dobermann'],
    ['ro', 'sport', 'judo'],
    ['ro', 'farg', 'ocru'],
  ] as const)('%s/%s knows %s', (lang, dict, word) => {
    expect(isKnownWord(lang, dict, word)).toBe(true);
  });

  it('covers every Swedish tätort and småort and every Romanian locality', () => {
    expect(getDictionary('sv', 'svensk-ort').entries.length).toBeGreaterThan(6500);
    expect(getDictionary('ro', 'rumansk-ort').entries.length).toBeGreaterThan(9000);
    expect(getDictionary('ro', 'vatten').entries.length).toBeGreaterThan(7500);
  });
});

describe('Romanian animals and plants from Wikidata (BJ-423)', () => {
  it.each([
    ['fagel', 'Dropie'],
    ['fagel', 'Cinteză'],
    ['fisk', 'Obleț'],
    ['fisk', 'Clean'],
    ['djur', 'Panda roșu'],
    ['djur', 'Bizon'],
    ['insekt', 'Rădașcă'],
    ['vaxt', 'Brusture'],
    ['vaxt', 'Valeriană'],
  ] as const)('ro/%s knows %s', (dict, word) => {
    expect(isKnownWord('ro', dict, word)).toBe(true);
  });

  it('covers Romanian species names, not only the hand-made lists', () => {
    expect(getDictionary('ro', 'fagel').entries.length).toBeGreaterThan(900);
    expect(getDictionary('ro', 'djur').entries.length).toBeGreaterThan(1900);
    expect(isKnownWord('ro', 'fisk', 'Elefant african')).toBe(false);
    expect(isKnownWord('ro', 'fagel', 'Gallus lafayetii')).toBe(false);
  });
});

describe('fuller hand-made everyday lists (BJ-424)', () => {
  it.each([
    ['ro', 'krydda', 'Wasabi'],
    ['ro', 'gronsak', 'Gogoșar'],
    ['ro', 'frukt', 'Coarnă'],
    ['ro', 'blomma', 'Stânjenel'],
    ['ro', 'trad', 'Jneapăn'],
    ['ro', 'dryck', 'Vinars'],
    ['ro', 'instrument', 'Tulnic'],
    ['ro', 'fordon', 'Mocăniță'],
    ['ro', 'klader', 'Cojocel'],
    ['ro', 'kroppsdel', 'Omoplat'],
    ['sv', 'krydda', 'Svartkummin'],
    ['sv', 'gronsak', 'Romanesco'],
    ['sv', 'frukt', 'Morell'],
    ['sv', 'dryck', 'Portvin'],
    ['sv', 'instrument', 'Vevlira'],
    ['sv', 'fordon', 'Sparkstötting'],
    ['sv', 'klader', 'Lusekofta'],
    ['sv', 'kroppsdel', 'Skulderblad'],
  ] as const)('%s/%s knows %s', (lang, dict, word) => {
    expect(isKnownWord(lang, dict, word)).toBe(true);
  });

  it('leaves out words that are not in the category', () => {
    expect(isKnownWord('ro', 'frukt', 'Ciocolată')).toBe(false);
    expect(isKnownWord('sv', 'fordon', 'Motorsåg')).toBe(false);
    expect(getDictionary('ro', 'klader').entries.length).toBeGreaterThan(180);
  });
});
