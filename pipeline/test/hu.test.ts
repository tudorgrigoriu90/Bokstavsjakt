import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList } from '../src/bundle';
import type { ImportContext } from '../src/country';
import { country as hu } from '../src/countries/hu';
import {
  HU_IMPORTS,
  HU_LEGISLATION,
  decreeNames,
  feorPages,
  feorRoles,
  kshCounties,
  kshSettlements,
  protectedSpecies,
  watersOfAct,
} from '../src/countries/hu-sources';
import { recordedQuery } from '../src/wdlists';
import { xlsx } from './zip';

const seedDir = join(__dirname, '..', 'seed', 'hu');
const seed = (list: string): string[] =>
  parseSeedList(readFileSync(join(seedDir, `${list}.txt`), 'utf8'));

describe('Hungarian first names: the annex of the names decree (BJ-439)', () => {
  const page =
    'rendelet 1. melléklet 1. Női utónevek A 1. Abélia 2. Abigél B 3. Babett Cs 4. Csilla ' +
    '2. Férfi utónevek A 1. Aba 2. Ábel Dzs 3. Dzsenó 4. Zsülien Vissza az oldal tetejére';

  it('reads the numbered names of a part, without the letter headings', () => {
    expect(decreeNames(page, '1. Női utónevek', '2. Férfi utónevek')).toEqual([
      'Abélia',
      'Abigél',
      'Babett',
      'Csilla',
    ]);
    expect(decreeNames(page, '2. Férfi utónevek', null)).toEqual([
      'Aba',
      'Ábel',
      'Dzsenó',
      'Zsülien',
    ]);
    // A missing end marker reads to the end.
    expect(decreeNames('X 1. Anna Y', 'X', 'Z')).toEqual(['Anna']);
  });

  it('notices a changed layout', () => {
    expect(() => decreeNames(page, '3. Egyéb', null)).toThrow('"3. Egyéb" not found');
    expect(() => decreeNames('X 1. Anna Mária 2. Bea', 'X', null)).toThrow(
      'unexpected entry 1: "Anna Mária"',
    );
    expect(() => decreeNames('X 1. Anna xy z 2. Bea', 'X', null)).toThrow('unexpected entry 1');
    expect(() => decreeNames('X 1.', 'X', null)).toThrow('unexpected entry 1: ""');
  });

  it('ships both official lists whole: 2012 boys’ and 2691 girls’ names, none on both', () => {
    const boys = seed('fiu');
    const girls = seed('lany');
    expect(boys).toHaveLength(2012);
    expect(girls).toHaveLength(2691);
    expect(boys).toEqual(expect.arrayContaining(['László', 'István', 'Zoltán', 'Ödön', 'Gyula']));
    expect(girls).toEqual(expect.arrayContaining(['Mária', 'Erzsébet', 'Zsuzsanna', 'Ágnes']));
    const both = new Set(boys);
    expect(girls.filter((n) => both.has(n))).toEqual([]);
    expect(hu.inputs['pojknamn']).toEqual(['fiu']);
    expect(hu.inputs['flicknamn']).toEqual(['lany']);
    expect(hu.inputs['fornamn']).toEqual(['fiu', 'lany']);
    expect(hu.nameLists).toEqual([]);
  });
});

describe('the KSH gazetteer (BJ-439)', () => {
  const rows = [
    ['Budapest', '13578', 'főváros', 'főváros'],
    ['Budapest 01. ker.', '', 'fővárosi kerület', 'főváros'],
    ['Győr', '25584', 'megyei jogú város', 'Győr-Moson-Sopron'],
    ['Szár', '1', 'község', 'Fejér'],
    ['Ács', '2', 'város', 'Komárom-Esztergom'],
    ['Kömlő', '3', 'község'],
  ];

  it('lists every settlement without the districts of Budapest', () => {
    expect(kshSettlements(rows)).toEqual(['Ács', 'Budapest', 'Győr', 'Kömlő', 'Szár']);
  });

  it('lists the counties bare and with "vármegye" and "megye"', () => {
    expect(kshCounties(rows)).toEqual([
      'Fejér',
      'Fejér megye',
      'Fejér vármegye',
      'Győr-Moson-Sopron',
      'Győr-Moson-Sopron megye',
      'Győr-Moson-Sopron vármegye',
      'Komárom-Esztergom',
      'Komárom-Esztergom megye',
      'Komárom-Esztergom vármegye',
    ]);
  });

  it('ships the 3155 settlements of 2026-01-01 and the 19 counties', () => {
    const places = seed('telepules');
    expect(places).toHaveLength(3155);
    expect(places).toEqual(expect.arrayContaining(['Budapest', 'Győr', 'Pécs', 'Ócsa', 'Üllő']));
    expect(seed('varmegye')).toHaveLength(57);
    expect(seed('varmegye')).toEqual(
      expect.arrayContaining(['Pest', 'Pest megye', 'Pest vármegye']),
    );
  });
});

const WATERS_HTML = [
  '<p>1. melléklet a 2011. évi CXCVI. törvényhez</p>',
  '<p>1. Az államhatárt alkotó vagy metsző folyók</p><table>',
  '<tr><td>Duna</td><td>417 km</td></tr>',
  '<tr><td>a)</td><td>Ráckevei-Duna</td><td>58 km</td></tr>',
  '<tr><td>*</td><td>Tisza *</td><td>597,5 km</td></tr>',
  '<tr><td>Hossz</td><td>nincs</td></tr><tr><td></td></tr></table>',
  '<p>ab) Mosoni-Duna 125 km</p><p>2. az 1. pontban felsorolt</p>',
  '<p>4. Az államhatárt alkotó vagy metsző vízfolyások</p><table>',
  '<tr><td>Rába-patak</td><td>Rába</td><td>12 km</td></tr>',
  '<tr><td>Határ menti árok</td><td>Kis-Duna.</td><td>3 km</td></tr>',
  '<tr><td>Kis-patak</td><td>x</td></tr></table>',
  '<p>II. Az állam kizárólagos tulajdonában lévő vízilétesítmények</p>',
  '<p>7. Az államhatárt alkotó vagy metsző, valamint a 20 m<sup>3</sup></p><table>',
  '<tr><td>Tisza-tó</td><td>127</td></tr><tr><td>x</td><td>y</td><td>1</td></tr><tr><td>z</td><td>y</td></tr></table>',
  '<p>Összetett vízilétesítmények</p>',
  '<p>III. Természetes tavak 1. a Balaton, 2. a Velencei-tó (x), 3. a Fertő-tó</p>',
  '<p>országos törzshálózati vasúti pályák</p>',
  '<p>2. melléklet a 2011. évi CXCVI. törvényhez</p><p>3. a Nemtó</p>',
].join('\n');

describe('waters of the national assets act (BJ-439)', () => {
  it('reads rivers, branches, streams and their receiving waters, reservoirs and lakes', () => {
    expect(watersOfAct(WATERS_HTML)).toEqual([
      'Balaton',
      'Duna',
      'Fertő-tó',
      'Kis-Duna',
      'Mosoni-Duna',
      'Rába',
      'Rába-patak',
      'Ráckevei-Duna',
      'Tisza',
      'Tisza-tó',
      'Velencei-tó',
    ]);
    expect(watersOfAct('<p>no annex</p>')).toEqual([]);
  });

  it('ships the 230 waters of the annex', () => {
    expect(seed('viz-torveny')).toHaveLength(230);
    expect(seed('viz-torveny')).toEqual(
      expect.arrayContaining(['Duna', 'Tisza', 'Balaton', 'Zala']),
    );
  });
});

const SPECIES_HTML = [
  '<table><tr><td>a</td><td>b</td><td>c</td></tr>',
  '<tr><td>0</td><td>AVES</td><td>x</td><td>y</td><td>before the first table</td></tr>',
  '<tr><td>Sorszám</td><td>Rendszertani kategória</td><td>Tudományos név</td><td>Szerző</td><td>Magyar elnevezés</td><td>Érték</td><td>Megj.</td></tr>',
  '<tr><td>1</td><td>AVES *</td><td></td><td></td><td></td><td></td><td></td></tr>',
  '<tr><td>2</td><td></td><td>Ciconia</td><td>ciconia</td><td>fehér gólya (gólya, eszterág)</td><td>100 000</td><td></td></tr>',
  '<tr><td>3</td><td></td><td>Bubo</td><td>bubo</td><td>uhu2</td><td>x</td><td></td></tr>',
  '<tr><td>4</td><td></td><td>X</td><td>y</td><td>nincs magyar neve</td><td></td><td></td></tr>',
  '<tr><td>5</td><td></td><td>X</td><td>y</td><td>szarka faj</td><td></td><td></td></tr>',
  '<tr><td>6</td><td>MAMMALIA</td><td></td><td></td><td></td><td></td><td></td></tr>',
  '<tr><td>7</td><td></td><td>Lutra</td><td>lutra</td><td>vidra*</td><td></td><td></td></tr>',
  '<tr><td>8</td><td>Mustelidae</td><td></td><td></td><td></td><td></td><td></td></tr>',
  '<tr><td>9</td><td></td><td>Meles</td><td>meles</td><td>borz</td><td></td><td></td></tr>',
  '<tr><td>10</td><td></td><td>Y</td><td>y</td><td></td><td></td><td></td></tr>',
  '<tr><td>11</td><td>ANGIOSPERMATOPHYTA</td><td></td><td></td><td></td></tr>',
  '<tr><td>12</td><td></td><td>Adonis vernalis</td><td>tavaszi hérics</td><td>x</td></tr>',
  '<tr><td>13</td><td></td><td>Z</td></tr></table>',
].join('\n');

describe('protected species of the nature decree (BJ-439)', () => {
  it('reads the Hungarian names of one group, other names in parentheses too', () => {
    expect(protectedSpecies(SPECIES_HTML, 'bird')).toEqual([
      'eszterág',
      'fehér gólya',
      'gólya',
      'uhu',
    ]);
    expect(protectedSpecies(SPECIES_HTML, 'mammal')).toEqual(['borz', 'vidra']);
    expect(protectedSpecies(SPECIES_HTML, 'plant')).toEqual(['tavaszi hérics']);
    expect(protectedSpecies(SPECIES_HTML, 'fish')).toEqual([]);
  });

  it('ships the six lists of the decree', () => {
    const sizes = Object.fromEntries(
      ['emlos', 'madar', 'hal', 'rovar', 'egyeb-allat', 'noveny'].map((g) => [
        g,
        seed(`vedett-${g}`).length,
      ]),
    );
    expect(sizes).toEqual({
      emlos: 153,
      madar: 797,
      hal: 46,
      rovar: 691,
      'egyeb-allat': 235,
      noveny: 1347,
    });
  });
});

describe('FEOR-08 job titles (BJ-439)', () => {
  it('finds the unit-group pages and their typical job titles', () => {
    expect(
      feorPages('<a href="1/1110.html">x</a><a href="1/1110.html"></a><a href="2/2111.html">'),
    ).toEqual(['1/1110.html', '2/2111.html']);
    const page =
      '<h2>1110</h2><ul class="occ_role"><li>Alkotmánybíró</li><li>Hírlapárus, trafikos</li>' +
      '<li>Hivatal elnöke, elnökhelyettese</li><li>Úszómester (uszodában)</li></ul><ul><li>no</li></ul>';
    expect(feorRoles(page)).toEqual([
      'Alkotmánybíró',
      'Hírlapárus',
      'trafikos',
      'Hivatal elnöke, elnökhelyettese',
      'Úszómester (uszodában)',
    ]);
    expect(feorRoles('<p>no list</p>')).toEqual([]);
  });
});

describe('the Hungarian imports (BJ-439)', () => {
  /** Answers for every source a loader reads. */
  const get: ImportContext['get'] = async (url, valid = () => true) => {
    const reply = (body: string | Buffer): Buffer => {
      const bytes = typeof body === 'string' ? Buffer.from(body) : body;
      if (!valid(bytes)) throw new Error(`invalid answer for ${url}`);
      return bytes;
    };
    if (url.includes('A2500010')) {
      return reply('<p>1. Női utónevek A 1. Anna 2. Éva 2. Férfi utónevek 1. Ádám 2. Béla</p>');
    }
    if (url.includes('A1100196')) return reply(WATERS_HTML);
    if (url.includes('A0100013')) return reply(SPECIES_HTML);
    if (url.endsWith('.xlsx')) {
      return reply(
        xlsx([
          ['title'],
          [],
          ['head'],
          [],
          ['Győr', '1', 'város', 'Győr-Moson-Sopron'],
          ['Összesen'],
        ]),
      );
    }
    if (url.endsWith('feorlista.html')) return reply('<a href="1/1110.html">');
    if (url.endsWith('1/1110.html'))
      return reply('<ul class="occ_role"><li>Kormánybiztos</li></ul>');
    if (url.includes('esco/api')) {
      const results = [
        { uri: 'u', title: 't', preferredLabel: { hu: 'pék' }, alternativeLabel: { hu: ['sütő'] } },
      ];
      return reply(JSON.stringify({ total: 1, _embedded: { results } }));
    }
    if (url.includes('wiktionary')) {
      return reply(
        JSON.stringify({ query: { categorymembers: [{ ns: 0, title: 'alma', type: 'page' }] } }),
      );
    }
    throw new Error(`unexpected ${url}`);
  };
  const lists: Record<string, string[]> = {
    'wd-allatok': ['Szürke farkas', 'Etióp farkas', 'Vörös farkas', 'Barna medve'],
    'wd-madarak': ['Fehér gólya', 'Fekete gólya', 'Kis gólya'],
    'wd-novenyek': ['Kocsányos tölgy', 'Csertölgy', 'Molyhos tölgy', 'Magyar tölgy'],
    'wd-gombak': ['Ízletes vargánya', 'Nyári vargánya', 'Sötét vargánya'],
  };
  const ctx: ImportContext = { get, seed: (list) => lists[list] ?? [] };
  const expected: Record<string, string[]> = {
    fiu: ['Ádám', 'Béla'],
    lany: ['Anna', 'Éva'],
    telepules: ['Győr'],
    varmegye: ['Győr-Moson-Sopron', 'Győr-Moson-Sopron megye', 'Győr-Moson-Sopron vármegye'],
    'feor-munkakor': ['Kormánybiztos'],
    'esco-foglalkozas': ['pék', 'sütő'],
    'allat-alapszo': ['farkas', 'gólya'],
    'noveny-alapszo': ['tölgy'],
    'gomba-alapszo': ['vargánya'],
    'viz-torveny': watersOfAct(WATERS_HTML),
    'vedett-emlos': ['borz', 'vidra'],
    'vedett-madar': ['eszterág', 'fehér gólya', 'gólya', 'uhu'],
    'vedett-hal': [],
    'vedett-rovar': [],
    'vedett-egyeb-allat': [],
    'vedett-noveny': ['tavaszi hérics'],
  };

  it.each(HU_IMPORTS.map((imp) => [imp.list, imp] as const))(
    '%s loads its sources',
    async (list, imp) => {
      const entries = await imp.load(ctx);
      expect(entries).toEqual(list.startsWith('wikt-') ? ['alma'] : expected[list]);
    },
  );

  it('are recorded with their provenance and feed a dictionary', () => {
    const used = new Set(Object.values(hu.inputs).flat());
    for (const imp of HU_IMPORTS) {
      expect(used.has(imp.list)).toBe(true);
      expect(imp.story).toBe('BJ-439');
      const meta = JSON.parse(readFileSync(join(seedDir, `${imp.list}.meta.json`), 'utf8')) as {
        licence: string;
        source: string;
      };
      expect(meta).toMatchObject({ licence: imp.licence, source: imp.source });
      expect(readFileSync(join(seedDir, `${imp.list}.txt`), 'utf8')).toContain(
        `npm run source-import -w @bokstavsjakt/pipeline -- hu/${imp.list}`,
      );
    }
    const legislation = HU_IMPORTS.filter((i) => i.licence === HU_LEGISLATION).map((i) => i.list);
    expect(legislation).toEqual([
      'fiu',
      'lany',
      'viz-torveny',
      'vedett-emlos',
      'vedett-madar',
      'vedett-hal',
      'vedett-rovar',
      'vedett-egyeb-allat',
      'vedett-noveny',
    ]);
  });

  it('every recorded Wikidata list was made by its query and feeds a dictionary', () => {
    const used = new Set(Object.values(hu.inputs).flat());
    for (const list of hu.wdLists) {
      expect(used.has(list.list)).toBe(true);
      const file = join(seedDir, `${list.list}.txt`);
      expect(existsSync(file)).toBe(true);
      expect(recordedQuery(readFileSync(file, 'utf8'))).toBe(list.query);
    }
  });

  it('every dictionary has at least 40 entries in its lists (OQ-244)', () => {
    for (const [dict, names] of Object.entries(hu.inputs)) {
      const entries = new Set(
        names.flatMap((n) => seed(n).map((e) => e.toLocaleLowerCase('hu-HU'))),
      );
      expect([dict, entries.size >= 40]).toEqual([dict, true]);
    }
  });

  it('keeps Hungarian two-word species names that look Latin to the default rule', () => {
    expect(hu.latinNameEndings).not.toContain('a');
    expect(hu.latinNameEndings).not.toContain('i');
  });
});
