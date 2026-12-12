// Poland (BJ-427): the seed lists, the recorded queries and the importers of official registers.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { parseSeedList } from '../src/bundle';
import { buildAll } from '../src/run';
import type { CountryImport, ImportFormat } from '../src/country';
import { country as pl } from '../src/countries/pl';
import {
  ESCO_API,
  downloadEsco,
  downloadWiktionaryLinks,
  escoRecord,
} from '../src/importers/download';
import { cleanNames, ksngPolishNames, readImport, titleCase, utf8 } from '../src/importers/formats';
import {
  IMPORTS,
  downloadApiFiles,
  importFile,
  renderImport,
  runImport,
  type ImportList,
} from '../src/importers';
import { columnIndex, xlsxRows, xlsxSheetNames, xmlText } from '../src/importers/xlsx';
import { readZip, zipEntry } from '../src/importers/zip';
import { labelsOf, taxaTitlesOf } from '../src/queries';
import { WD_LISTS, isLatinName, renderWdList, withHeadWords } from '../src/wdlists';
import type { FetchLike } from '../src/wikidata';

const seedDir = join(__dirname, '../seed/pl');
const enc = (text: string): Uint8Array => new TextEncoder().encode(text);

// ---- A small ZIP writer for the tests (stored or deflated entries). ----

interface Entry {
  readonly name: string;
  readonly data?: Uint8Array | string;
  /** 0 stored, 8 deflated (default), anything else is written as is. */
  readonly method?: number;
}

function zip(entries: readonly Entry[]): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const raw = Buffer.from(
      typeof e.data === 'string' ? enc(e.data) : (e.data ?? new Uint8Array()),
    );
    const method = e.method ?? 8;
    const body = method === 8 ? deflateRawSync(raw) : raw;
    const name = Buffer.from(e.name, 'utf8');
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(method, 8);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(name.length, 26);
    local.push(head, name, body);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(method, 10);
    dir.writeUInt32LE(body.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, name);
    offset += 30 + name.length + body.length;
  }
  const dirBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dirBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, dirBytes, end, Buffer.from('comment')]));
}

const WORKBOOK = (sheets: string): string =>
  `<workbook xmlns:r="r"><sheets>${sheets}</sheets></workbook>`;
const RELS = (rels: string): string => `<Relationships>${rels}</Relationships>`;

/** A workbook with one sheet "Arkusz" whose rows are `rows` (inline and shared strings). */
function xlsx(sheetXml: string, extra: readonly Entry[] = []): Uint8Array {
  return zip([
    {
      name: 'xl/workbook.xml',
      data: WORKBOOK('<sheet name="Arkusz" sheetId="1" r:id="rId1"/><sheet sheetId="2"/>'),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: RELS(
        '<Relationship Target="x"/><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>',
      ),
    },
    {
      name: 'xl/sharedStrings.xml',
      data: '<sst><si><t>nazwa</t></si><si><t>rodzaj</t></si><si><r><t>Wi</t></r><r><t>sła</t></r></si><si><t>rzeka</t></si></sst>',
    },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
    ...extra,
  ]);
}

const SHEET = [
  '<worksheet><sheetData>',
  '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>',
  '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"/><c r="C2" t="s"><v>3</v></c></row>',
  '<row r="3"><c t="inlineStr"><is><t>Odra; Nysa &amp; Co</t></is></c><c/><c t="s"><v>3</v></c></row>',
  '<row r="4"><c r="A4" t="inlineStr"><is><t>Wigry</t></is></c><c r="C4"><v>jezioro</v></c></row>',
  '<row r="5"><c r="A5" t="s"><v>99</v></c><c r="C5" t="s"><v>3</v></c></row>',
  '<row r="6"><c r="A6" t="inlineStr"><is><t>Krótki</t></is></c></row>',
  '</sheetData></worksheet>',
].join('');

describe('ZIP reader (BJ-427)', () => {
  it('reads stored and deflated entries and skips folders', () => {
    const files = readZip(
      zip([
        { name: 'folder/' },
        { name: 'folder/a.csv', data: 'stored', method: 0 },
        { name: 'b.txt', data: 'zażółć' },
      ]),
    );
    expect([...files.keys()]).toEqual(['folder/a.csv', 'b.txt']);
    expect(utf8(zipEntry(files, '.CSV'))).toBe('stored');
    expect(utf8(files.get('b.txt') as Uint8Array)).toBe('zażółć');
  });

  it('refuses what it cannot read', () => {
    expect(() => readZip(enc('not a zip at all, just text'))).toThrow('not a ZIP archive');
    expect(() => readZip(zip([{ name: 'x', data: 'x', method: 12 }]))).toThrow(
      'compression method 12',
    );
    const broken = zip([{ name: 'x', data: 'x', method: 0 }]);
    const dir = Buffer.from(broken).indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    const badDir = new Uint8Array(broken);
    badDir[dir] = 0;
    expect(() => readZip(badDir)).toThrow('broken ZIP directory');
    const badLocal = new Uint8Array(broken);
    badLocal[0] = 0;
    expect(() => readZip(badLocal)).toThrow('broken ZIP entry x');
    expect(() => zipEntry(new Map(), '.csv')).toThrow('found 0');
  });
});

describe('XLSX reader (BJ-427)', () => {
  it('reads shared, inline and plain cells, filling gaps', () => {
    expect(xlsxRows(xlsx(SHEET), 'Arkusz')).toEqual([
      ['nazwa', '', 'rodzaj'],
      ['Wisła', '', 'rzeka'],
      ['Odra; Nysa & Co', '', 'rzeka'],
      ['Wigry', '', 'jezioro'],
      ['', '', 'rzeka'],
      ['Krótki'],
    ]);
    expect(xlsxSheetNames(xlsx(SHEET))).toEqual(['Arkusz']);
  });

  it('decodes XML text and cell references', () => {
    expect(xmlText('&lt;a&gt; &quot;b&quot; &apos;c&apos; &#261; &#x17C; &AMP;')).toBe(
      '<a> "b" \'c\' ą ż &',
    );
    expect(columnIndex('A1')).toBe(0);
    expect(columnIndex('AB12')).toBe(27);
  });

  it('finds sheets by absolute targets and reports missing ones', () => {
    const absolute = zip([
      { name: 'xl/workbook.xml', data: WORKBOOK('<sheet name="S" r:id="r1"/>') },
      { name: 'xl/_rels/workbook.xml.rels', data: RELS('<Relationship Id="r1" Target="/s.xml"/>') },
      { name: 's.xml', data: '<row><c t="s"><v>0</v></c></row>' },
    ]);
    expect(xlsxRows(absolute, 'S')).toEqual([['']]);
    expect(() => xlsxRows(xlsx(SHEET), 'Inny')).toThrow('workbook has no sheet "Inny"');
    const noRels = zip([{ name: 'xl/workbook.xml', data: WORKBOOK('<sheet name="S"/>') }]);
    expect(() => xlsxRows(noRels, 'S')).toThrow('sheet "S" is missing');
    expect(() => xlsxRows(zip([{ name: 'a', data: '' }]), 'S')).toThrow('no sheet');
    expect(xlsxSheetNames(zip([{ name: 'a', data: '' }]))).toEqual([]);
  });
});

/** Files of the formats, as small as the format allows. */
const PESEL_M = enc(
  '\uFEFFIMIĘ_PIERWSZE,PŁEĆ,LICZBA_WYSTĄPIEŃ\r\nJAN-PAWEŁ,MĘŻCZYZNA,300\r\nPIOTR,MĘŻCZYZNA,500\r\nMARIA,MĘŻCZYZNA,10\r\nMD,MĘŻCZYZNA,900\r\n\r\n',
);
const PESEL_K = enc(
  'IMIĘ_PIERWSZE,PŁEĆ,LICZBA_WYSTĄPIEŃ\n"MARIA",KOBIETA,500\nŁUCJA,KOBIETA,99\nANNA,KOBIETA,500\n',
);
const SIMC = zip([
  {
    name: 'SIMC_Urzedowy_2026-12-11.csv',
    data: '\uFEFFWOJ;POW;GMI;RODZ_GMI;RM;MZ;NAZWA;SYM;SYMPOD;STAN_NA\n12;61;01;1;96;1;Kraków;0950463;0950463;2026-01-01\n02;24;04;2;01;1;Jemna;0855434;0855434\n10;61;01;1;96;1;Łódź;0958301;0958301;2026-01-01\n',
  },
]);
const TERC = zip([
  {
    name: 'TERC.csv',
    data: 'WOJ;POW;GMI;RODZ;NAZWA;NAZWA_DOD;STAN_NA\n02;;;;DOLNOŚLĄSKIE;województwo;2026-01-01\n02;01;;;bolesławiecki;powiat;2026-01-01\n',
  },
]);
const KSNG = [
  '                    Państwa',
  '                    Terytoria niesamodzielne',
  'Spis treści',
  '            Część I',
  '            Państwa',
  '',
  'pol. Afganistan, D. Afganistanu, Mc. Afganistanie; Islamska Republika',
  '',
  '  Afganistanu*',
  'stol. Kabul, D. Kabulu, Mc. Kabulu; trl. Kābol (dari) //',
  'pol. Beniﬁ ndm.',
  'stol. Porto-Novo ndm.; Kotonu (siedziba władz) ndm.; Cotonou',
  'pol. Wyspy Świętego Tomasza i Książęca, D. Wysp Świętego Tomasza',
  '  i Książęcej, Mc. Wyspach;',
  'stol. Doha, Ad-Dauha, D. Dohy, Ad-Dauhy, Mc. Dosze;',
  'pol. Bez odmiany',
  '                    Terytoria niesamodzielne',
  'pol. Grenlandia, D. Grenlandii',
].join('\n');
const KZIS = [
  'Dziennik Ustaw – 5 – Poz. 1534',
  '111101 Parlamentarzysta',
  '111102 Polityk (minister, sekretarz / podsekretarz stanu)',
  '111190 Pozostali przedstawiciele władz publicznych',
  '111101 Parlamentarzysta drugi raz',
  '235920 Trener osobisty (coach, mentor, tutor)',
  '231101 Nauczyciel akademickiS',
  '311204 Kosztorysant',
  'budowlany',
  'Dziennik Ustaw – 6 – Poz. 1534',
  '311205 Inspektor nadzoru budowlanego w zakresie',
  'robót',
  'drogowych',
  '411001 Pracownik biurowy / sekretarka',
  '',
  '512001 Kucharz',
].join('\n');
const ESCO = [
  JSON.stringify({ uri: 'u1', preferredLabel: 'lekarz/lekarka', alternativeLabel: ['medyk'] }),
  JSON.stringify({
    uri: 'u2',
    preferredLabel: null,
    alternativeLabel: ['ab', 'a, b', 'x'.repeat(41)],
  }),
  JSON.stringify({
    uri: 'u3',
    preferredLabel: 'kierownik działu do spraw jakości',
    alternativeLabel: [],
  }),
  '',
].join('\n');
const WIKT = JSON.stringify({
  'Indeks:Polski - Owoce': ['owoc', 'jabłko', 'siny', 'malina', 'czarna porzeczka', 'z', 'organy'],
  'Indeks:Polski - Kolory': ['czerwony', 'niebieski'],
});

const read = (format: ImportFormat, files: readonly (Uint8Array | string)[]): string[] =>
  readImport(
    format,
    files.map((f) => (typeof f === 'string' ? enc(f) : f)),
  );

describe('formats of official files (BJ-427)', () => {
  it('cleans names: one spelling, no explanations, numbers or long names', () => {
    expect(
      cleanNames([
        ' Kraków ',
        'Kraków',
        'kraków',
        'Nowy  Sącz',
        'Kotonu (siedziba)',
        'Route 66',
        'a b c d e',
        '',
        'Ad-Dauha*',
      ]),
    ).toEqual(['Ad-Dauha', 'Kotonu', 'Kraków', 'Nowy Sącz']);
    expect(titleCase('JAN-PAWEŁ', 'pl')).toBe('Jan-Paweł');
    expect(titleCase('İBRAHİM', 'pl')).toBe('Ibrahim');
    expect(titleCase("O'NEIL MARIA", 'pl')).toBe("O'Neil Maria");
  });

  it('turns the PESEL first-name files into a counts table', () => {
    expect(
      read({ format: 'pesel-names', locale: 'pl', minBearers: 100, minLength: 3 }, [
        PESEL_M,
        PESEL_K,
      ]),
    ).toEqual([
      'name\tmen\twomen\ttotal',
      'Maria\t10\t500\t510',
      'Anna\t0\t500\t500',
      'Piotr\t500\t0\t500',
      'Jan-Paweł\t300\t0\t300',
    ]);
    expect(() =>
      read({ format: 'pesel-names', locale: 'pl', minBearers: 1, minLength: 1 }, ['IMIE\n']),
    ).toThrow('unexpected header "IMIE"');
    expect(() =>
      read({ format: 'pesel-names', locale: 'pl', minBearers: 1, minLength: 1 }, [
        'IMIĘ_PIERWSZE,PŁEĆ,LICZBA_WYSTĄPIEŃ\nJAN;5',
      ]),
    ).toThrow('bad row "JAN;5"');
  });

  it('reads TERYT localities and units', () => {
    expect(read({ format: 'teryt-simc', kinds: ['96'] }, [SIMC])).toEqual(['Kraków', 'Łódź']);
    expect(read({ format: 'teryt-terc', kind: 'województwo' }, [TERC])).toEqual(['DOLNOŚLĄSKIE']);
    // A file without the column selects nothing.
    expect(read({ format: 'teryt-simc', kinds: ['96'] }, [TERC])).toEqual([]);
    expect(read({ format: 'teryt-terc', kind: 'powiat' }, [SIMC])).toEqual([]);
    expect(
      read({ format: 'teryt-terc', kind: 'powiat' }, [zip([{ name: 'a.csv', data: '' }])]),
    ).toEqual([]);
  });

  it('reads names from a sheet, in a ZIP or alone', () => {
    const rivers: ImportFormat = {
      format: 'xlsx-names',
      sheet: 'Arkusz',
      names: ['nazwa'],
      kind: { column: 'rodzaj', kinds: ['rzeka'] },
      maxWords: 3,
    };
    expect(read(rivers, [xlsx(SHEET)])).toEqual(['Nysa & Co', 'Odra', 'Wisła']);
    const inZip = zip([
      { name: 'readme.txt', data: 'x' },
      {
        name: 'Export/inny.xlsx',
        data: zip([{ name: 'xl/workbook.xml', data: WORKBOOK('') }]),
        method: 0,
      },
      { name: 'Export/PRNG.XLSX', data: xlsx(SHEET), method: 0 },
    ]);
    expect(read({ ...rivers, kind: undefined, names: ['nazwa', 'brak'] }, [inZip])).toEqual([
      'Krótki',
      'Nysa & Co',
      'Odra',
      'Wigry',
      'Wisła',
    ]);
    expect(() => read({ ...rivers, sheet: 'Inny' }, [inZip])).toThrow(
      'no workbook with a sheet "Inny"',
    );
    const empty = xlsx('<worksheet><sheetData></sheetData></worksheet>');
    expect(read(rivers, [empty])).toEqual([]);
  });

  it('reads the states and capitals of the KSNG list', () => {
    expect(read({ format: 'ksng-text', part: 'states' }, [KSNG])).toEqual([
      'Afganistan',
      'Benifi',
      'Wyspy Świętego Tomasza i Książęca',
    ]);
    expect(read({ format: 'ksng-text', part: 'capitals' }, [KSNG])).toEqual([
      'Ad-Dauha',
      'Doha',
      'Kabul',
      'Kotonu',
      'Porto-Novo',
    ]);
    expect(ksngPolishNames('Sucre ndm.; La Paz (siedziba rządu i parlamentu) ndm.')).toEqual([
      'Sucre',
      'La Paz',
    ]);
    expect(() => read({ format: 'ksng-text', part: 'states' }, [])).toThrow(
      '"Państwa" was not found',
    );
    expect(() =>
      read({ format: 'ksng-text', part: 'states' }, ['  Terytoria niesamodzielne\n  Państwa']),
    ).toThrow('was not found');
  });

  it('reads the occupations of the KZiS act', () => {
    expect(read({ format: 'occupation-codes-text', maxWords: 3 }, [KZIS])).toEqual([
      'Kosztorysant budowlany',
      'Kucharz',
      'Nauczyciel akademicki',
      'Parlamentarzysta',
      'Polityk',
      'Trener osobisty',
    ]);
  });

  it('reads ESCO titles with the BJ-420 rule', () => {
    expect(
      read({ format: 'esco-occupations', language: 'pl', maxWords: 3, maxChars: 40 }, [ESCO]),
    ).toEqual(['lekarka', 'lekarz', 'medyk']);
  });

  it('reads a Wiktionary index without generic words, adjectives and verbs', () => {
    const owoce: ImportFormat = {
      format: 'wiktionary-index',
      page: 'Indeks:Polski - Owoce',
      words: ['Owoc'],
      adjectives: false,
      maxWords: 3,
    };
    expect(read(owoce, [WIKT])).toEqual(['czarna porzeczka', 'jabłko', 'malina', 'organy']);
    expect(
      read(
        {
          format: 'wiktionary-index',
          page: 'Indeks:Polski - Kolory',
          adjectives: true,
          maxWords: 1,
        },
        [WIKT],
      ),
    ).toEqual(['czerwony', 'niebieski']);
    expect(() => read({ ...owoce, page: 'Indeks:Polski - Brak' }, [WIKT])).toThrow('no page');
  });
});

/** A fetch that answers each URL with the first matching canned answer. */
function canned(answers: readonly [RegExp, number, unknown][]): FetchLike & { urls: string[] } {
  const urls: string[] = [];
  const fetchImpl = async (url: string) => {
    urls.push(url);
    const hit = answers.find(([re]) => re.test(url));
    const [, status, body] = hit ?? [/./, 404, null];
    return { ok: status === 200, status, json: async () => body, headers: { get: () => null } };
  };
  return Object.assign(fetchImpl, { urls });
}

const quick = { sleep: async () => undefined, attempts: 1 };

describe('API downloads (BJ-427)', () => {
  it('keeps the labels of one language of an ESCO result', () => {
    expect(
      escoRecord(
        { uri: 'u', preferredLabel: { pl: 'piekarz' }, alternativeLabel: { pl: ['piekarka', 7] } },
        'pl',
      ),
    ).toEqual({ uri: 'u', preferredLabel: 'piekarz', alternativeLabel: ['piekarka'] });
    expect(escoRecord({ uri: 'u', title: 'Piekarz' }, 'pl')).toEqual({
      uri: 'u',
      preferredLabel: 'Piekarz',
      alternativeLabel: [],
    });
    expect(escoRecord({ uri: 'u' }, 'pl').preferredLabel).toBeNull();
  });

  it('downloads every ESCO occupation, page by page, sorted by URI', async () => {
    const results = (uris: string[]) => ({
      _embedded: { results: uris.map((uri) => ({ uri, preferredLabel: { pl: uri } })) },
    });
    const fetchImpl = canned([
      [/limit=1&offset=0/, 200, { total: 27 }],
      [
        /full=true&limit=25&offset=0/,
        200,
        results(['b', ...Array.from({ length: 24 }, (_, i) => `c${i}`)]),
      ],
      [/full=true&limit=25&offset=1/, 500, null],
      [/full=false&limit=25&offset=1/, 200, results(['a', 'b2'])],
    ]);
    const text = await downloadEsco('pl', fetchImpl, { ...quick, pauseMs: 0 });
    const uris = text
      .trim()
      .split('\n')
      .map((l) => (JSON.parse(l) as { uri: string }).uri);
    expect(uris.slice(0, 3)).toEqual(['a', 'b', 'b2']);
    expect(uris).toHaveLength(27);
    expect(fetchImpl.urls[0]).toContain(
      `${ESCO_API}?language=pl&type=occupation&selectedVersion=v1.2.0`,
    );
  });

  it('fails when ESCO answers fewer occupations than it counts', async () => {
    const empty = canned([
      [/limit=1&offset=0/, 200, { total: 1 }],
      [/full=true/, 200, {}],
    ]);
    await expect(downloadEsco('pl', empty, quick)).rejects.toThrow(
      'ESCO: 0 of 1 occupations received',
    );
    const broken = canned([
      [/limit=1&offset=0/, 200, { total: 2 }],
      [/full=true/, 500, null],
      [/full=false/, 200, {}],
    ]);
    await expect(downloadEsco('pl', broken, { attempts: 1, pauseMs: 1 })).rejects.toThrow(
      'ESCO: 0 of 2 occupations received',
    );
    expect(await downloadEsco('pl', canned([[/./, 200, {}]]), quick)).toBe('\n');
  });

  it('downloads the links of Wiktionary pages with continuation', async () => {
    const pages = (links: Record<string, string[] | undefined>) => ({
      query: {
        pages: Object.entries(links).map(([title, l]) => ({
          title,
          ...(l === undefined ? {} : { links: l.map((t) => ({ title: t })) }),
        })),
      },
    });
    let call = 0;
    const fetchImpl: FetchLike = async () => {
      call++;
      const body =
        call === 1
          ? {
              continue: { plcontinue: '1|0|x', continue: '||' },
              ...pages({ A: ['b', 'a'], B: undefined }),
            }
          : call === 2
            ? { ...pages({ B: ['c'], Other: ['z'] }) }
            : {};
      return { ok: true, status: 200, json: async () => body };
    };
    const text = await downloadWiktionaryLinks('pl.wiktionary.org', ['B', 'A'], fetchImpl, {
      ...quick,
      pauseMs: 0,
    });
    expect(JSON.parse(text)).toEqual({ A: ['a', 'b'], B: ['c'] });
    await expect(
      downloadWiktionaryLinks(
        'pl.wiktionary.org',
        ['A'],
        async () => ({
          ok: true,
          status: 200,
          json: async () => ({}),
        }),
        quick,
      ),
    ).rejects.toThrow('Wiktionary: no links on A');
  });
});

describe('imported lists (BJ-427)', () => {
  const owoce: ImportList = {
    lang: 'pl',
    list: 'wikt-owoce',
    about: 'owoce',
    files: [
      {
        name: 'w.json',
        url: 'https://pl.wiktionary.org/w/api.php',
        api: { kind: 'wiktionary', site: 'pl.wiktionary.org' },
      },
    ],
    read: {
      format: 'wiktionary-index',
      page: 'Indeks:Polski - Owoce',
      adjectives: false,
      maxWords: 3,
    },
    meta: {
      source: 'Wikisłownik',
      licence: 'CC-BY-SA-4.0',
      url: 'https://pl.wiktionary.org',
      retrieved: '2026-12-12',
    },
    story: 'BJ-427',
  };
  const esco: ImportList = {
    ...owoce,
    list: 'zawod-esco',
    files: [
      { name: 'e.jsonl', url: ESCO_API, how: 'fetch', api: { kind: 'esco', language: 'pl' } },
    ],
    read: { format: 'esco-occupations', language: 'pl', maxWords: 3, maxChars: 40 },
  };
  const names: ImportList = {
    ...owoce,
    list: 'imie',
    files: [{ name: 'm.csv', url: 'https://dane.gov.pl' }],
    read: { format: 'pesel-names', locale: 'pl', minBearers: 1, minLength: 1 },
  };

  it('come from the country modules', () => {
    expect(IMPORTS.filter((l) => l.lang === 'pl').map((l) => l.list)).toEqual(
      (pl.imports as readonly CountryImport[]).map((l) => l.list),
    );
    expect(importFile(names)).toBe('imie.counts.tsv');
    expect(importFile(owoce)).toBe('wikt-owoce.txt');
  });

  it('record their files, provenance and reading rule in the header', () => {
    const text = renderImport({ ...esco, about: 'zawody' }, ['lekarz']);
    expect(text.split('\n')).toEqual([
      '# zawody (BJ-427).',
      '# Source: Wikisłownik; CC-BY-SA-4.0; https://pl.wiktionary.org; files of 2026-12-12.',
      '# Generated by `npm run import -w @bokstavsjakt/pipeline -- pl/zawod-esco --from <download folder>` from:',
      `#   e.jsonl: ${ESCO_API}`,
      '#     (fetch)',
      '# Read as: {"format":"esco-occupations","language":"pl","maxWords":3,"maxChars":40}',
      'lekarz',
      '',
    ]);
  });

  it('download the API files, then read every list from the folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bj-import-'));
    try {
      const fetchImpl = canned([
        [/limit=1&offset=0/, 200, { total: 1 }],
        [
          /full=true/,
          200,
          { _embedded: { results: [{ uri: 'u', preferredLabel: { pl: 'lekarz' } }] } },
        ],
        [
          /wiktionary/,
          200,
          { query: { pages: [{ title: 'Indeks:Polski - Owoce', links: [{ title: 'jabłko' }] }] } },
        ],
      ]);
      const files = await downloadApiFiles([owoce, esco, owoce, names], dir, fetchImpl, {
        ...quick,
        pauseMs: 0,
      });
      expect(files.sort()).toEqual(['e.jsonl', 'w.json']);
      expect(readdirSync(dir).sort()).toEqual(['e.jsonl', 'w.json']);
      const out = runImport(owoce, dir);
      expect(out.file).toBe('wikt-owoce.txt');
      expect(parseSeedList(out.text)).toEqual(['jabłko']);
      expect(out.meta).toEqual(owoce.meta);
      expect(() => runImport(names, dir)).toThrow('pl/imie: missing');
      writeFileSync(join(dir, 'w.json'), JSON.stringify({ 'Indeks:Polski - Owoce': ['z'] }));
      expect(() => runImport(owoce, dir)).toThrow('pl/wikt-owoce: the files gave no entries');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Polish recorded queries (BJ-427)', () => {
  it('walk the subclass tree and filter labels when asked', () => {
    const q = labelsOf('pl', ['Q11004'], { minSitelinks: 15, deep: true });
    expect(q).toContain('?i (wdt:P31|wdt:P279)/wdt:P279* ?c');
    expect(q).toContain('FILTER(LANG(?label) = "pl" && ?s >= 15)');
    expect(labelsOf('pl', ['Q28640'], { pattern: '^[a-z"]+$' })).toContain(
      'FILTER(LANG(?label) = "pl" && REGEX(STR(?label), "^[a-z\\"]+$"))',
    );
  });

  it('keep bracketed species titles and leave Latin ones out in the query', () => {
    const q = taxaTitlesOf('pl', ['Q5113']);
    expect(q).toContain('VALUES ?g { wd:Q5113 }');
    expect(q).toContain('schema:isPartOf <https://pl.wikipedia.org/>');
    expect(q).not.toContain('CONTAINS(STR(?label), "(")');
    expect(q).toContain('STRBEFORE(?t, " ") != STRBEFORE(STR(?s), " ")');
  });

  it('add the genus words that head at least three species names', () => {
    expect(
      withHeadWords(
        [
          'Lew afrykański',
          'Lew azjatycki',
          'Lew berberyjski',
          'Sikora modra',
          'Sikora uboga',
          'Sikora',
          'Ul ul',
          'Ul a',
          'Ul b',
          'kos zwyczajny',
          'kos a',
          'kos b',
        ],
        3,
      ),
    ).toContain('Lew');
    const added = withHeadWords(
      ['Sikora modra', 'Sikora uboga', 'Sikora', 'Ul a', 'Ul b', 'Ul c'],
      2,
    );
    expect(added).toEqual(['Sikora modra', 'Sikora uboga', 'Sikora', 'Ul a', 'Ul b', 'Ul c']);
  });

  it('record a taxon list with its genus words', () => {
    const list = WD_LISTS.find((l) => l.lang === 'pl' && l.list === 'wd-ptaki');
    expect(list?.headWords).toBe(3);
    expect(list?.latinNameEndings).toEqual([]);
    const text = renderWdList(
      list as NonNullable<typeof list>,
      ['Sikora modra', 'Sikora uboga', 'Sikora czarnogłowa', 'Kos (ptak)', 'Parus major'],
      '2026-12-12',
    );
    const entries = parseSeedList(text);
    expect(entries).toEqual([
      'Kos',
      'Parus major',
      'Sikora',
      'Sikora czarnogłowa',
      'Sikora modra',
      'Sikora uboga',
    ]);
    expect(text).toContain(
      '# Plus the first word of a multi-word label when at least 3 labels start with it.',
    );
    expect(isLatinName('Sikora modra', list?.latinNameEndings)).toBe(false);
  });
});

describe('Polish seed lists (BJ-427)', () => {
  const lines = (list: string): string[] =>
    parseSeedList(readFileSync(join(seedDir, `${list}.txt`), 'utf8'));
  const lists = readdirSync(seedDir)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => f.slice(0, -4));

  it('have no hand-made list: every list carries its own provenance', () => {
    expect(lists.filter((l) => !readdirSync(seedDir).includes(`${l}.meta.json`))).toEqual([]);
  });

  it.each(lists)('%s has no duplicate and no empty entry', (list) => {
    const entries = lines(list);
    expect(entries.length).toBeGreaterThan(0);
    expect(new Set(entries).size).toBe(entries.length);
  });

  it('has the 1,020 cities of TERYT, the 16 voivodeships and the KSNG states and capitals', () => {
    expect(lines('miasto-teryt')).toHaveLength(1020);
    expect(lines('miasto-teryt')).toEqual(
      expect.arrayContaining(['Kraków', 'Łódź', 'Żywiec', 'Bielsko-Biała']),
    );
    expect(lines('wojewodztwo-teryt')).toHaveLength(16);
    expect(lines('panstwo-ksng')).toHaveLength(197);
    expect(lines('panstwo-ksng')).toEqual(
      expect.arrayContaining(['Polska', 'Wyspy Świętego Tomasza i Książęca']),
    );
    expect(lines('stolica-ksng')).toEqual(
      expect.arrayContaining([
        'Warszawa',
        'Doha',
        'Ad-Dauha',
        'Porto-Novo',
        'Kotonu',
        'Sucre',
        'La Paz',
      ]),
    );
  });

  it('keeps first names of at least 200 bearers, in the Latin script', () => {
    const names = lines('imie-pesel');
    expect(names).toEqual(expect.arrayContaining(['Anna', 'Piotr', 'Zofia', 'Łucja']));
    expect(names.filter((n) => !/^\p{Script=Latin}[\p{Script=Latin}' -]*$/u.test(n))).toEqual([]);
  });

  it('lose no Polish word to the profanity lists of Polish rooms (OQ-216)', () => {
    const { removed } = buildAll({ seedDir: join(__dirname, '../seed'), lang: 'pl' });
    // Only a Latin species epithet named after the mycologist Fuckel, caught by the English list.
    expect(Object.entries(removed).filter(([, words]) => words.length > 0)).toEqual([
      ['svamp', ['korticifraga fuckela']],
    ]);
  });
});
