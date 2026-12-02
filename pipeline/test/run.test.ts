import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DICTIONARY_TYPES } from '@bokstavsjakt/content';
import { DICT_INPUTS } from '../src/config';
import { SQL_SEED_PATH, buildAll, bundlePath, staleFiles, writeOutputs } from '../src/run';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bj-pipeline-'));
  mkdirSync(join(dir, 'seed/sv'), { recursive: true });
  writeFileSync(
    join(dir, 'seed/sv/sources.json'),
    JSON.stringify({ source: 'Fixture', licence: 'CC0-1.0', url: null, retrieved: '2026-12-01' }),
  );
  writeFileSync(join(dir, 'seed/sv/stad.txt'), '# cities\nLund\nMalmö\n');
  writeFileSync(join(dir, 'seed/sv/svensk-ort.txt'), 'Åre\nLund\n');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const inputs = { stad: ['stad', 'svensk-ort'], 'svensk-ort': ['svensk-ort'] } as const;

describe('buildAll', () => {
  it('builds bundles from composed seed lists plus the SQL seed', () => {
    const out = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs });
    expect(out.bundles.map((b) => [b.dict, b.entries])).toEqual([
      ['stad', ['lund', 'malmö', 'åre']],
      ['svensk-ort', ['lund', 'åre']],
    ]);
    expect([...out.files.keys()]).toEqual([
      bundlePath('sv', 'stad'),
      bundlePath('sv', 'svensk-ort'),
      SQL_SEED_PATH,
    ]);
    expect(out.compressedBytes).toBeGreaterThan(0);
    expect(out.removed).toEqual({ stad: [], 'svensk-ort': [] });
  });

  it('produces byte-identical output for the same input', () => {
    const a = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs });
    const b = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs });
    expect([...a.files]).toEqual([...b.files]);
  });

  it('merges Wikidata lists when a cache directory is given', () => {
    const wd = join(dir, 'wikidata/sv');
    mkdirSync(wd, { recursive: true });
    writeFileSync(join(wd, 'stad.txt'), 'Kiruna\n');
    writeFileSync(join(wd, 'retrieved.txt'), '2026-12-03\n');
    const out = buildAll({
      seedDir: join(dir, 'seed'),
      lang: 'sv',
      inputs,
      wikidataDir: join(dir, 'wikidata'),
    });
    const stad = out.bundles.find((b) => b.dict === 'stad');
    expect(stad?.entries).toContain('kiruna');
    expect(stad?.meta.source).toBe('Fixture; Wikidata (Swedish labels via SPARQL)');
    expect(stad?.meta.retrieved).toBe('2026-12-03');
    expect(out.bundles.find((b) => b.dict === 'svensk-ort')?.meta.source).toBe('Fixture');
  });

  it('fails when the size budget is exceeded', () => {
    expect(() =>
      buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs, budgetBytes: 10 }),
    ).toThrow(/budget/);
  });

  it('rejects seed metadata with a licence outside the allow-list', () => {
    writeFileSync(
      join(dir, 'seed/sv/sources.json'),
      JSON.stringify({ source: 'x', licence: 'proprietary', url: null, retrieved: '2026-12-01' }),
    );
    expect(() => buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs })).toThrow(
      /allow-list/,
    );
  });

  it('writes outputs and detects stale files', () => {
    const out = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs });
    const root = join(dir, 'root');
    expect(staleFiles(root, out.files)).toHaveLength(3);
    writeOutputs(root, out.files);
    expect(staleFiles(root, out.files)).toEqual([]);
    writeFileSync(join(root, SQL_SEED_PATH), 'changed');
    expect(staleFiles(root, out.files)).toEqual([SQL_SEED_PATH]);
    expect(readFileSync(join(root, bundlePath('sv', 'stad')), 'utf8')).toBe(
      out.files.get(bundlePath('sv', 'stad')),
    );
  });
});

describe('shipped dictionaries', () => {
  const repo = join(__dirname, '../..');
  const out = buildAll({ seedDir: join(repo, 'pipeline/seed'), lang: 'sv' });

  it('configures a bundle for every dictionary type', () => {
    expect(Object.keys(DICT_INPUTS).sort()).toEqual([...DICTIONARY_TYPES].sort());
  });

  it('committed bundles and SQL seed are up to date (run `npm run build -w @bokstavsjakt/pipeline`)', () => {
    expect(staleFiles(repo, out.files)).toEqual([]);
  });

  it('fit the 6 MB compressed budget', () => {
    expect(out.compressedBytes).toBeLessThanOrEqual(6 * 1024 * 1024);
  });

  it('have substantial seed lists', () => {
    const size = (dict: string): number =>
      out.bundles.find((b) => b.dict === dict)?.entries.length ?? 0;
    expect(size('kommun')).toBe(290);
    expect(size('landskap')).toBe(25);
    expect(size('land')).toBeGreaterThanOrEqual(190);
    expect(size('stad')).toBeGreaterThanOrEqual(500);
    expect(size('fornamn')).toBeGreaterThanOrEqual(400);
    expect(size('grundamne')).toBe(118);
    for (const b of out.bundles) expect(b.entries.length).toBeGreaterThanOrEqual(15);
  });
});
