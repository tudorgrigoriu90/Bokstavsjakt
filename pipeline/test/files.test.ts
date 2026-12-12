import type { CountryFileList, DerivedSource, FileSource } from '../src/country';
import {
  FILE_LISTS,
  cleanName,
  describeRule,
  distinctNames,
  fileListNames,
  headWords,
  parseCsv,
  parseJsonRows,
  parseSparqlTsv,
  renderFileList,
  rowMatches,
  rowNames,
  sparqlCell,
  type FileReader,
  type Row,
} from '../src/files';

const META: CountryFileList['meta'] = {
  source: 'Test office',
  licence: 'CC-BY-4.0',
  url: 'https://example.org',
  retrieved: '2026-12-11',
};

/** A reader over in-memory files, tables and seed lists. */
function reader(
  files: Record<string, string> = {},
  tables: Record<string, Row[]> = {},
  seeds: Record<string, string[]> = {},
): FileReader & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    text: (file) => {
      const text = files[file];
      if (text === undefined) throw new Error(`no file ${file}`);
      return text;
    },
    sqlite: (file, table, columns) => {
      calls.push(`${file}:${table}:${columns.join(',')}`);
      return tables[`${file}:${table}`] ?? [];
    },
    seed: (list) => seeds[list] ?? [],
  };
}

const file = (over: Partial<FileSource>): FileSource => ({
  kind: 'file',
  file: 'f.csv',
  download: 'https://example.org/f.csv',
  format: 'csv',
  columns: ['text'],
  ...over,
});

const list = (
  source: FileSource | DerivedSource,
  over: Partial<CountryFileList> = {},
): CountryFileList => ({
  list: 'test',
  about: 'test names',
  source,
  meta: META,
  ...over,
});

describe('file lists (BJ-431)', () => {
  describe('parseCsv', () => {
    it('reads quoted cells, doubled quotes, commas, CRLF and a BOM', () => {
      const csv = '﻿"a","b",c\r\n"x, y","say ""hi""",3\r\n"",z,\n';
      expect(parseCsv(csv)).toEqual([
        { a: 'x, y', b: 'say "hi"', c: '3' },
        { a: '', b: 'z', c: '' },
      ]);
    });

    it('keeps a last line without a newline and fills missing cells', () => {
      expect(parseCsv('a,b\n1')).toEqual([{ a: '1', b: '' }]);
      expect(parseCsv('a\n\n2\n')).toEqual([{ a: '2' }]);
      expect(parseCsv('')).toEqual([]);
    });
  });

  describe('SPARQL TSV', () => {
    it('decodes literals, language tags, datatypes, IRIs and escapes', () => {
      expect(sparqlCell('"Kábul"@cs')).toBe('Kábul');
      expect(sparqlCell('"2008-02-17"^^<http://www.w3.org/2001/XMLSchema#date>')).toBe(
        '2008-02-17',
      );
      expect(sparqlCell('<http://example.org/x>')).toBe('http://example.org/x');
      expect(sparqlCell('"S\\u00e3o \\"T\\""')).toBe('São "T"');
      expect(sparqlCell(' plain ')).toBe('plain');
    });

    it('keys the rows by variable name', () => {
      const tsv = '?c\t?label\t?status\n<x>\t"Aruba"@cs\t<s/CURRENT>\n<y>\t"Kosovo"@cs\n';
      expect(parseSparqlTsv(tsv)).toEqual([
        { c: 'x', label: 'Aruba', status: 's/CURRENT' },
        { c: 'y', label: 'Kosovo', status: '' },
      ]);
      expect(parseSparqlTsv('')).toEqual([]);
    });
  });

  it('reads a JSON array of objects and refuses anything else', () => {
    expect(parseJsonRows('[{"a":1}]')).toEqual([{ a: 1 }]);
    expect(() => parseJsonRows('{"a":1}')).toThrow('expected a JSON array of objects');
    expect(() => parseJsonRows('[1]')).toThrow('expected a JSON array of objects');
    expect(() => parseJsonRows('[null]')).toThrow('expected a JSON array of objects');
  });

  it('filters rows by values and by a case-insensitive pattern', () => {
    const row = { objekt: 'Řeka', code: 7, end: null };
    expect(rowMatches(row)).toBe(true);
    expect(rowMatches(row, { objekt: { pattern: 'řeka|jezero' } })).toBe(true);
    expect(rowMatches(row, { objekt: ['Řeka'], code: ['7'] })).toBe(true);
    expect(rowMatches(row, { objekt: ['Jezero'] })).toBe(false);
    expect(rowMatches(row, { end: ['x'] })).toBe(false);
  });

  it('takes the names of several columns, array cells and split cells', () => {
    const row = { jmeno: 'Vídeň; Wien', alt: ['a/b', 'c'], none: null };
    expect(rowNames(row, ['jmeno', 'none'], '[;,]')).toEqual(['Vídeň', 'Wien', '']);
    expect(rowNames(row, ['alt'], '/')).toEqual(['a', 'b', 'c']);
    expect(rowNames(row, ['jmeno'])).toEqual(['Vídeň; Wien']);
  });

  describe('cleanName', () => {
    it.each([
      ['  Ústí   nad Labem ', 'Ústí nad Labem'],
      ['Viby, Sollentuna', 'Viby'],
      ['Labe (řeka)', 'Labe'],
      ['Žirafa', 'Žirafa'],
    ])('%s → %s', (raw, clean) => {
      expect(cleanName(raw)).toBe(clean);
    });

    it.each(['', '-', 'Q42', 'Praha 1', 'a/b', 'x_y', 'one two three four five'])(
      'rejects %j',
      (raw) => {
        expect(cleanName(raw)).toBeNull();
      },
    );

    it('follows the length rule', () => {
      expect(cleanName('one two three four five', { maxWords: 6 })).toBe('one two three four five');
      expect(cleanName('abcdef', { maxLength: 5 })).toBeNull();
      expect(cleanName('abcde', { maxLength: 5 })).toBe('abcde');
    });
  });

  it('keeps the first spelling of names that differ only by case, in code-point order', () => {
    expect(distinctNames(['b', 'Ab', 'ab', 'Č', 'C'])).toEqual(['Ab', 'C', 'b', 'Č']);
  });

  describe('headWords', () => {
    const derived: DerivedSource = { kind: 'derived', from: ['x'], min: 2, notEndings: ['ý'] };
    it('keeps nouns shared by enough multi-word entries that are not entries themselves', () => {
      const entries = [
        'Kos černý',
        'Kos horský',
        'Kos skalní obecný',
        'Sýkora koňadra',
        'Sýkora modřinka',
        'Sýkora',
        'Mořský ježek',
        'Mořský koník',
        'FoH technik',
        'FoH zvukař',
        'Ab cd',
        'Ab ef',
        'Lev Africký',
        'Lev Indický',
        'Jen',
      ];
      expect(headWords(entries, derived)).toEqual(['Kos']);
      expect(headWords(entries, { ...derived, words: 2 })).toEqual(['Kos']);
      expect(headWords(entries, { ...derived, words: 2, min: 3 })).toEqual([]);
      expect(headWords(entries, { ...derived, min: 3 })).toEqual(['Kos']);
      expect(headWords(entries, { ...derived, min: 4 })).toEqual([]);
      expect(headWords(entries, { ...derived, except: ['Kos'] })).toEqual([]);
      expect(
        headWords(['Mořský ježek', 'Mořský koník'], { kind: 'derived', from: [], min: 2 }),
      ).toEqual(['Mořský']);
    });
  });

  describe('fileListNames', () => {
    it('reads a CSV, filters, rewrites, capitalises, cleans and de-duplicates', () => {
      const csv =
        'text,end\nJihočeský kraj,9999-09-09\nKraj Vysočina,9999-09-09\nPraha 1,9999-09-09\nStarý kraj,2000-01-01\nextra-Regio,9999-09-09\n';
      const source = file({
        where: { end: ['9999-09-09'] },
        replace: [
          [' kraj$', ''],
          ['^Kraj ', ''],
        ],
        capitalise: true,
      });
      expect(fileListNames(list(source), reader({ 'f.csv': csv }))).toEqual([
        'Extra-Regio',
        'Jihočeský',
        'Vysočina',
      ]);
    });

    it('reads SPARQL TSV and JSON', () => {
      const tsv = '?label\n"Česko"@cs\n"česko"@cs\n';
      expect(
        fileListNames(
          list(file({ format: 'sparql-tsv', file: 't.tsv', columns: ['label'] })),
          reader({ 't.tsv': tsv }),
        ),
      ).toEqual(['Česko']);
      const json = JSON.stringify([
        { preferredLabel: 'kuchař/kuchařka', alternativeLabel: ['šéfkuchař'] },
      ]);
      const esco = file({
        format: 'json',
        file: 'e.json',
        columns: ['preferredLabel', 'alternativeLabel'],
        split: '/',
        capitalise: true,
      });
      expect(fileListNames(list(esco, { maxLength: 40 }), reader({ 'e.json': json }))).toEqual([
        'Kuchař',
        'Kuchařka',
        'Šéfkuchař',
      ]);
    });

    it('asks SQLite for the name and filter columns of a table', () => {
      const r = reader(
        {},
        {
          'g.gpkg:NamedPlace': [
            { name: 'Vltava', type: 'Řeka' },
            { name: 'Sněžka', type: 'Hora' },
          ],
        },
      );
      const source = file({
        format: 'sqlite',
        file: 'g.gpkg',
        table: 'NamedPlace',
        columns: ['name'],
        where: { type: ['Řeka'] },
      });
      expect(fileListNames(list(source), r)).toEqual(['Vltava']);
      expect(r.calls).toEqual(['g.gpkg:NamedPlace:name,type']);
      const noTable = reader();
      fileListNames(list(file({ format: 'sqlite', file: 'g.gpkg' })), noTable);
      expect(noTable.calls).toEqual(['g.gpkg::text']);
    });

    it('derives head words from seed lists', () => {
      const r = reader({}, {}, { a: ['Učitel hudby', 'Učitel tance'], b: ['Učitel jazyků'] });
      const source: DerivedSource = { kind: 'derived', from: ['a', 'b'], min: 3 };
      expect(fileListNames(list(source), r)).toEqual(['Učitel']);
    });
  });

  it('describes the rule of a list', () => {
    expect(describeRule(list(file({})))).toBe('csv; every row; names from text; at most 4 words');
    expect(
      describeRule(
        list(
          file({
            format: 'sqlite',
            table: 'T',
            columns: ['a', 'b'],
            where: { k: ['x', 'y'], o: { pattern: 'p|q' } },
            split: ';',
            replace: [['^A ', '']],
            capitalise: true,
          }),
          { maxWords: 6, maxLength: 40 },
        ),
      ),
    ).toBe(
      'sqlite table T; rows where k is x / y and o matches /p|q/i; names from a + b split at /;/; replaced /^A / by ""; first letter upper-cased; at most 6 words and 40 characters',
    );
    expect(describeRule(list({ kind: 'derived', from: ['a', 'b'], min: 3 }))).toBe(
      'first words shared by at least 3 entries of several words of a, b, not already an entry; at most 4 words',
    );
    expect(
      describeRule(
        list({
          kind: 'derived',
          from: ['a'],
          min: 2,
          words: 2,
          notEndings: ['ý', 'á'],
          except: ['Chief', 'Outdoor'],
        }),
      ),
    ).toBe(
      'first words shared by at least 2 2-word entries of a, not ending in ý á, except Chief Outdoor, not already an entry; at most 4 words',
    );
  });

  it('renders the list with its source, rule and command', () => {
    const text = renderFileList({ ...list(file({})), lang: 'cs' }, ['A', 'B']);
    expect(text).toBe(
      [
        '# test names: Test office (CC-BY-4.0), retrieved 2026-12-11 (BJ-431).',
        '# Generated by `npm run file-lists -w @bokstavsjakt/pipeline -- cs --raw <downloads>` from f.csv, downloaded from https://example.org/f.csv:',
        '#   csv; every row; names from text; at most 4 words.',
        'A',
        'B',
        '',
      ].join('\n'),
    );
    const derived = renderFileList(
      { ...list({ kind: 'derived', from: ['a'], min: 2 }, { story: 'BJ-1' }), lang: 'cs' },
      [],
    );
    expect(derived).toContain('(BJ-1).');
    expect(derived).toContain('derived from the seed lists a:');
  });

  it('collects the file lists of every country with their country', () => {
    expect(FILE_LISTS.length).toBeGreaterThan(0);
    for (const l of FILE_LISTS) expect(typeof l.lang).toBe('string');
    const names = FILE_LISTS.map((l) => `${l.lang}/${l.list}`);
    expect(new Set(names).size).toBe(names.length);
  });
});
