// BJ-431, BJ-432 · Czech dictionaries, profanity list, library and seasons: known words from every source, sizes, and the
// profanity rules (whole words where a prefix would hit ordinary Czech words).
import {
  CATEGORY_THEMES,
  PROFANITY_LISTS,
  containsProfanity,
  defaultCategoryIds,
  dictionaryTypes,
  getCategoryLibrary,
  getDictionary,
  getSeasonalSets,
  isKnownWord,
  labelIn,
} from '../src';

describe('Czech dictionaries (BJ-431)', () => {
  it.each([
    // ČSÚ municipalities, typed with and without diacritics; world cities from ČÚZK and Wikidata
    ['stad', ['Praha', 'Brno', 'Ústí nad Labem', 'usti nad labem', 'Plzeň', 'Vídeň', 'Paříž']],
    ['cesky-ort', ['Olomouc', 'Český Krumlov', 'Hradec Králové', 'Abertamy']],
    ['kraj', ['Jihočeský kraj', 'Jihočeský', 'Vysočina', 'Kraj Vysočina', 'Moravskoslezský']],
    ['land', ['Německo', 'Spojené státy', 'Rakousko', 'Slovensko', 'Řecko', 'Česko']],
    ['huvudstad', ['Vídeň', 'Bratislava', 'Varšava', 'Kábul']],
    ['vatten', ['Vltava', 'Labe', 'Morava', 'Lipno I', 'Dunaj', 'Baltské moře', 'Amazonka']],
    ['ceske-hory', ['Šumava', 'Krkonoše', 'Sněžka']],
    ['djur', ['Liška', 'Kos černý', 'Kos', 'Medvěd hnědý', 'Bobr evropský', 'Kočka', 'Pes']],
    ['fagel', ['Kos černý', 'Sýkora koňadra']],
    ['fisk', ['Pstruh duhový', 'Kapr obecný']],
    ['insekt', ['Škvor obecný']],
    ['vaxt', ['Jabloň domácí', 'Hloh obecný', 'Jabloň', 'Banán']],
    ['svamp', ['Hřib smrkový', 'Hřib']],
    ['frukt', ['Jablko', 'Hruška', 'Švestka', 'Banán']],
    ['fornamn', ['Jan', 'Jiří', 'Petr', 'Eliška', 'Tereza', 'Kamila']],
    ['yrke', ['Kuchař', 'Lékař', 'Zedník', 'Hasič', 'Učitel', 'Řidič']],
    ['sport', ['Fotbal', 'Lední hokej', 'Florbal']],
    ['farg', ['Červená', 'Žlutá', 'Modrá', 'Zelená']],
  ] as const)('%s knows %j', (dict, words) => {
    expect(words.filter((w) => !isKnownWord('cs', dict, w))).toEqual([]);
  });

  it('has sizeable lists for the default categories', () => {
    const size = (dict: Parameters<typeof getDictionary>[1]): number =>
      getDictionary('cs', dict).entries.length;
    expect(size('stad')).toBeGreaterThan(8000);
    expect(size('cesky-ort')).toBeGreaterThan(5000);
    expect(size('land')).toBeGreaterThan(190);
    expect(size('vatten')).toBeGreaterThan(900);
    expect(size('djur')).toBeGreaterThan(5000);
    expect(size('vaxt')).toBeGreaterThan(3000);
    expect(size('fornamn')).toBeGreaterThan(900);
    expect(size('yrke')).toBeGreaterThan(5000);
  });

  it('adds its own dictionary types for Czech places, regions and mountains', () => {
    expect(dictionaryTypes('cs')).toEqual(
      expect.arrayContaining(['cesky-ort', 'kraj', 'ceske-hory']),
    );
  });

  it('stores entries folded, so ř and ř typed without háček are the same entry', () => {
    expect(getDictionary('cs', 'cesky-ort').entries).toContain('ricany');
    expect(isKnownWord('cs', 'cesky-ort', 'Ricany')).toBe(true);
  });
});

describe('Czech profanity list (BJ-431)', () => {
  it('is the LDNOOBW subset under CC BY 4.0', () => {
    const list = PROFANITY_LISTS.cs;
    expect(list.meta.licence).toBe('CC-BY-4.0');
    expect(list.meta.count).toBe(list.terms.length);
  });

  it.each(['kurva', 'Čurák', 'čuráci', 'píčus', 'zkurvysyn', 'šoustat', 'zmrd'])(
    'blocks %s in Czech text',
    (word) => {
      expect(containsProfanity(word, 'cs')).toBe(true);
    },
  );

  it.each([
    'soustava',
    'soustruh',
    'sousto',
    'kokotice',
    'píce',
    'Kundratice',
    'Kurdějov',
    'čumět',
    'žrát',
    'debil',
    'prdel',
  ])('lets %s through (whole words, mild words not listed)', (word) => {
    expect(containsProfanity(word, 'cs')).toBe(false);
  });

  it('applies the English list too', () => {
    expect(containsProfanity('fuck', 'cs')).toBe(true);
  });
});

describe('Czech category library and seasons (BJ-432)', () => {
  const library = getCategoryLibrary('cs');

  it('has at least 60 categories in every MVP theme, with stable ASCII ids', () => {
    expect(library.length).toBeGreaterThanOrEqual(60);
    const ids = library.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of library) expect(c.id).toMatch(/^[a-z]+\.[a-z0-9]+(?:-[a-z0-9]+)*$/);
    const mvp = CATEGORY_THEMES.filter((t) => t.phase === 'mvp').map((t) => t.id);
    for (const theme of mvp) {
      expect(library.filter((c) => c.theme === theme).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('starts rooms with Jméno, Zvíře, Město, Věc, Země, Rostlina, Povolání, Řeka', () => {
    expect(defaultCategoryIds('cs')).toEqual([
      'klassiker.jmeno',
      'klassiker.zvire',
      'klassiker.mesto',
      'klassiker.vec',
      'klassiker.zeme',
      'klassiker.rostlina',
      'klassiker.povolani',
      'klassiker.reka',
    ]);
    const byId = new Map(library.map((c) => [c.id, c]));
    expect(
      defaultCategoryIds('cs').map((id) => labelIn(byId.get(id)?.name ?? { en: '' }, 'cs')),
    ).toEqual(['Jméno', 'Zvíře', 'Město', 'Věc', 'Země', 'Rostlina', 'Povolání', 'Řeka']);
    // Věc (thing) has no list: the players decide.
    expect(byId.get('klassiker.vec')?.dict).toBeNull();
    expect(byId.get('klassiker.mesto')?.dict).toBe('stad');
  });

  it('links categories only to dictionaries Czechia ships', () => {
    const shipped = dictionaryTypes('cs');
    for (const c of library) if (c.dict !== null) expect(shipped).toContain(c.dict);
    for (const s of getSeasonalSets('cs')) {
      for (const c of s.categories) if (c.dict !== null) expect(shipped).toContain(c.dict);
    }
  });

  it('has the four Czech seasons in Prague calendar windows', () => {
    const windows = getSeasonalSets('cs').map((s) => [
      s.id,
      `${s.window.from.month}/${s.window.from.day}`,
      `${s.window.to.month}/${s.window.to.day}`,
    ]);
    expect(windows).toEqual([
      ['cs_velikonoce', '3/15', '4/30'],
      ['cs_statnost', '9/20', '9/30'],
      ['cs_mikulas', '11/28', '12/6'],
      ['cs_vanoce', '12/7', '1/6'],
    ]);
  });
});
