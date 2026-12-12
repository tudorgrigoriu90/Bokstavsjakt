import {
  BUNDLE_FORMAT,
  SIZE_BUDGET_BYTES,
  buildBundle,
  checkSizeBudget,
  gzipSize,
  parseSeedList,
  renderSql,
  serializeBundle,
  type SourceMeta,
} from '../src/bundle';
import { licenceRegistry } from '@bokstavsjakt/content';

const retrieved = '2026-12-01';
const meta: SourceMeta = {
  source: 'Fixture list',
  licence: 'CC0-1.0',
  url: null,
  retrieved: '2026-12-01',
};

describe('parseSeedList', () => {
  it('skips comments and blank lines and trims', () => {
    expect(parseSeedList('# header\n\n  Malmö \r\nLund\n   # indented comment\n')).toEqual([
      'Malmö',
      'Lund',
    ]);
  });
});

describe('buildBundle', () => {
  it('normalises, deduplicates and sorts by code point (not collation: ä < å < ö)', () => {
    const { bundle } = buildBundle('sv', 'stad', [
      {
        meta,
        entries: ['Örebro', 'Malmö', 'malmö', '  MALMÖ ', 'Åre', 'Ängelholm', 'Zürich', 'Göteborg'],
      },
    ]);
    expect(bundle.entries).toEqual(['göteborg', 'malmö', 'zurich', 'ängelholm', 'åre', 'örebro']);
    expect(bundle.meta).toEqual({ ...meta, count: 6 });
    expect(bundle.format).toBe(BUNDLE_FORMAT);
    expect(bundle.version).toMatch(/^[0-9a-f]{12}$/);
  });

  it('is deterministic and the version changes only with the data', () => {
    const a = buildBundle('sv', 'stad', [{ meta, entries: ['B', 'A'] }]).bundle;
    const b = buildBundle('sv', 'stad', [{ meta, entries: ['a', 'b', 'a'] }]).bundle;
    const c = buildBundle('sv', 'stad', [{ meta, entries: ['a', 'c'] }]).bundle;
    expect(serializeBundle(a)).toBe(serializeBundle(b));
    expect(c.version).not.toBe(a.version);
  });

  it('drops entries caught by the profanity filter and reports them (CNT-5)', () => {
    const { bundle, removed } = buildBundle('sv', 'fornamn', [
      { meta, entries: ['Anna', 'fitta', 'Fittja', 'Fuck', '!!!'] },
    ]);
    expect(bundle.entries).toEqual(['anna', 'fittja']);
    expect(removed).toEqual(['fitta', 'fuck']);
  });

  it('merges source metadata from several lists', () => {
    const other: SourceMeta = {
      ...meta,
      source: 'Other',
      url: 'https://example.org',
      retrieved: '2026-12-05',
    };
    const { bundle } = buildBundle('sv', 'land', [
      { meta, entries: ['Sverige'] },
      { meta: other, entries: ['Norge'] },
      { meta, entries: ['Danmark'] },
    ]);
    expect(bundle.meta).toEqual({
      source: 'Fixture list; Other',
      licence: 'CC0-1.0',
      url: null,
      retrieved: '2026-12-05',
      count: 3,
    });
    const same = buildBundle('sv', 'land', [
      { meta: other, entries: ['a'] },
      { meta: other, entries: ['b'] },
    ]);
    expect(same.bundle.meta.url).toBe('https://example.org');
  });

  it('CC0 inputs join an attribution licence, which the bundle then carries (BJ-414)', () => {
    const { bundle } = buildBundle('sv', 'land', [
      { meta, entries: ['a'] },
      {
        meta: { ...meta, source: 'ESCO', licence: 'CC-BY-4.0', url: 'https://esco.ec.europa.eu' },
        entries: ['b'],
      },
    ]);
    expect(bundle.meta.licence).toBe('CC-BY-4.0');
    // The attribution URL is the attributed source's, not dropped for the CC0 part.
    expect(bundle.meta.url).toBe('https://esco.ec.europa.eu');
    expect(bundle.meta.source).toContain('ESCO');
  });

  it('display forms: the first spelling of an entry whose accents were folded (BJ-425)', () => {
    const sources = [
      { meta, entries: ['Zürich', 'zurich', 'Lund', '  São   Paulo ', 'ZÜRICH'] },
      { meta, entries: ['Sao Paulo'] },
    ];
    const { bundle } = buildBundle('sv', 'stad', sources, undefined, { displayForms: true });
    expect(bundle.entries).toEqual(['lund', 'sao paulo', 'zurich']);
    // "Lund" lower-cases to its entry, so it needs no display form.
    expect(bundle.display).toEqual({ 'sao paulo': 'São Paulo', zurich: 'Zürich' });
    expect(buildBundle('sv', 'stad', sources).bundle.display).toBeUndefined();
    expect(Object.keys(buildBundle('sv', 'stad', sources).bundle)).not.toContain('display');
  });

  it('merges CC BY into CC BY-SA and credits every source with its licence (BJ-425)', () => {
    const { bundle } = buildBundle('sv', 'land', [
      { meta: { ...meta, source: 'Open list' }, entries: ['a'] },
      {
        meta: { source: 'Atlas', licence: 'CC-BY-4.0', url: 'https://atlas.example', retrieved },
        entries: ['b'],
      },
      {
        meta: { source: 'Wiki', licence: 'CC-BY-SA-4.0', url: 'https://wiki.example', retrieved },
        entries: ['c'],
      },
    ]);
    expect(bundle.meta.licence).toBe('CC-BY-SA-4.0');
    expect(bundle.meta.source).toBe(
      'Open list; Atlas (CC BY 4.0, https://atlas.example); Wiki (CC BY-SA 4.0, https://wiki.example)',
    );
    // Two links to credit: each is in the source text, the bundle has none of its own.
    expect(bundle.meta.url).toBeNull();
  });

  it("ranks a country's own licence like the licence it merges like", () => {
    const registry = licenceRegistry([
      {
        id: 'LicenseRef-Stats',
        name: 'Statistics office terms',
        url: 'https://stats.example/terms',
        attribution: 'Source: Statistics office.',
        mergesLike: 'CC-BY-4.0',
      },
      { id: 'LicenseRef-Law', name: 'Legislation', url: null, attribution: null, mergesLike: null },
      {
        id: 'LicenseRef-SA',
        name: 'Share-alike terms',
        url: null,
        attribution: null,
        mergesLike: 'CC-BY-SA-4.0',
      },
    ]);
    const stats = { source: 'Stats', licence: 'LicenseRef-Stats', url: null, retrieved };
    const sa = { source: 'Wiki', licence: 'CC-BY-SA-4.0', url: null, retrieved };
    const merged = buildBundle(
      'sv',
      'land',
      [
        { meta: stats, entries: ['a'] },
        { meta: sa, entries: ['b'] },
      ],
      registry,
    );
    expect(merged.bundle.meta.licence).toBe('CC-BY-SA-4.0');
    expect(merged.bundle.meta.source).toBe('Stats (Statistics office terms); Wiki (CC BY-SA 4.0)');
    // A licence that merges with nothing, and two different share-alike licences, stay apart.
    const law = { source: 'Law', licence: 'LicenseRef-Law', url: null, retrieved };
    const otherSa = { source: 'SA', licence: 'LicenseRef-SA', url: null, retrieved };
    for (const pair of [
      [law, stats],
      [sa, otherSa],
    ]) {
      expect(() =>
        buildBundle(
          'sv',
          'land',
          pair.map((m) => ({ meta: m, entries: ['a'] })),
          registry,
        ),
      ).toThrow(/cannot be merged into one licence/);
    }
  });

  it('refuses unmergeable licences, no inputs, empty output and bad metadata', () => {
    expect(() =>
      buildBundle('sv', 'land', [
        { meta: { ...meta, licence: 'OFL-1.1' }, entries: ['a'] },
        { meta: { ...meta, licence: 'CC-BY-4.0' }, entries: ['b'] },
      ]),
    ).toThrow(/cannot be merged into one licence, got OFL-1.1, CC-BY-4.0/);
    expect(() => buildBundle('sv', 'land', [])).toThrow(/no input/);
    expect(() => buildBundle('sv', 'land', [{ meta, entries: ['', '  '] }])).toThrow(/empty/);
    expect(() =>
      buildBundle('sv', 'land', [{ meta: { ...meta, retrieved: 'today' }, entries: ['a'] }]),
    ).toThrow(/retrieved/);
  });
});

describe('size budget (CNT-4)', () => {
  it('is 6 MB', () => {
    expect(SIZE_BUDGET_BYTES).toBe(6 * 1024 * 1024);
  });

  it('measures gzip size and fails the build when over budget', () => {
    const text = 'abc'.repeat(1000);
    expect(gzipSize(text)).toBeLessThan(text.length);
    expect(checkSizeBudget([text, text])).toBe(2 * gzipSize(text));
    expect(() => checkSizeBudget([text], 10)).toThrow(/over the 10 byte budget/);
  });
});

describe('renderSql', () => {
  it('replaces the language rows and escapes quotes', () => {
    const { bundle } = buildBundle('sv', 'stad', [{ meta, entries: ["L'Aquila", 'Lund'] }]);
    const sql = renderSql([bundle]);
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'sv';");
    expect(sql).toContain("  ('sv', 'stad', 'l''aquila'),\n  ('sv', 'stad', 'lund');");
    expect(sql.startsWith('-- Generated')).toBe(true);
    expect(sql.endsWith('commit;\n')).toBe(true);
  });
});
