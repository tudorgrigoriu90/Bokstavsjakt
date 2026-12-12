// BJ-431 · Czech dictionaries and profanity list: known words from every source, sizes, and the
// profanity rules (whole words where a prefix would hit ordinary Czech words).
import {
  PROFANITY_LISTS,
  containsProfanity,
  dictionaryTypes,
  getDictionary,
  isKnownWord,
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
