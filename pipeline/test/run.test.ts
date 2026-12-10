import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DICTIONARY_TYPES, dictionaryTypes } from '@bokstavsjakt/content';
import { DICT_INPUTS } from '../src/config';
import {
  SQL_SEED_PATH,
  buildAll,
  buildAllLanguages,
  bundlePath,
  staleFiles,
  writeOutputs,
} from '../src/run';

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

describe('buildAllLanguages', () => {
  beforeEach(() => {
    mkdirSync(join(dir, 'seed/ro'), { recursive: true });
    writeFileSync(
      join(dir, 'seed/ro/sources.json'),
      JSON.stringify({ source: 'Fixture', licence: 'CC0-1.0', url: null, retrieved: '2026-12-09' }),
    );
    writeFileSync(join(dir, 'seed/ro/oras.txt'), 'Brașov\nIași\n');
  });
  const byLang = { sv: inputs, ro: { stad: ['oras'] } } as const;

  it('builds every language and one SQL seed that replaces each of them', () => {
    const out = buildAllLanguages({ seedDir: join(dir, 'seed') }, byLang);
    expect(out.bundles.map((b) => `${b.lang}/${b.dict}`)).toEqual([
      'sv/stad',
      'sv/svensk-ort',
      'ro/stad',
    ]);
    expect(out.bundles[2]?.entries).toEqual(['brasov', 'iasi']);
    expect([...out.files.keys()]).toEqual([
      bundlePath('sv', 'stad'),
      bundlePath('sv', 'svensk-ort'),
      bundlePath('ro', 'stad'),
      SQL_SEED_PATH,
    ]);
    const sql = out.files.get(SQL_SEED_PATH) ?? '';
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'ro';");
    expect(sql).toContain("  ('ro', 'stad', 'brasov'),");
    expect(out.removed).toEqual({ 'sv/stad': [], 'sv/svensk-ort': [], 'ro/stad': [] });
  });

  it('skips a language without inputs and checks one budget over all of them', () => {
    expect(
      buildAllLanguages({ seedDir: join(dir, 'seed') }, { ro: byLang.ro }).bundles,
    ).toHaveLength(1);
    expect(() =>
      buildAllLanguages({ seedDir: join(dir, 'seed'), budgetBytes: 10 }, byLang),
    ).toThrow(/budget/);
  });
});

describe('shipped dictionaries', () => {
  const repo = join(__dirname, '../..');
  const out = buildAllLanguages({ seedDir: join(repo, 'pipeline/seed') });

  it('configures every dictionary type in some language, and what content ships', () => {
    const all = new Set([...Object.keys(DICT_INPUTS.sv), ...Object.keys(DICT_INPUTS.ro)]);
    expect([...all].sort()).toEqual([...DICTIONARY_TYPES].sort());
    expect(Object.keys(DICT_INPUTS.sv).sort()).toEqual(dictionaryTypes('sv').sort());
    expect(Object.keys(DICT_INPUTS.ro).sort()).toEqual(dictionaryTypes('ro').sort());
  });

  it('builds one language from its configured inputs by default', () => {
    const ro = buildAll({ seedDir: join(repo, 'pipeline/seed'), lang: 'ro' });
    expect(ro.bundles.map((b) => b.dict).sort()).toEqual(dictionaryTypes('ro').sort());
  });

  it('replaces both languages in the SQL seed', () => {
    const sql = out.files.get(SQL_SEED_PATH) ?? '';
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'ro';");
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'sv';");
  });

  it('committed bundles and SQL seed are up to date (run `npm run build -w @bokstavsjakt/pipeline`)', () => {
    expect(staleFiles(repo, out.files)).toEqual([]);
  });

  it('fit the 6 MB compressed budget', () => {
    expect(out.compressedBytes).toBeLessThanOrEqual(6 * 1024 * 1024);
  });

  it('have substantial seed lists', () => {
    const size = (dict: string, lang = 'sv'): number =>
      out.bundles.find((b) => b.lang === lang && b.dict === dict)?.entries.length ?? 0;
    expect(size('kommun')).toBe(290);
    expect(size('landskap')).toBe(25);
    expect(size('land')).toBeGreaterThanOrEqual(190);
    expect(size('stad')).toBeGreaterThanOrEqual(500);
    expect(size('fornamn')).toBeGreaterThanOrEqual(400);
    expect(size('grundamne')).toBe(118);
    expect(size('land', 'ro')).toBeGreaterThanOrEqual(190);
    expect(size('judet', 'ro')).toBe(42);
    expect(size('rumansk-ort', 'ro')).toBeGreaterThanOrEqual(300);
    expect(size('fornamn', 'ro')).toBeGreaterThanOrEqual(250);
    for (const b of out.bundles) expect(b.entries.length).toBeGreaterThanOrEqual(15);
  });

  it('a list with its own <name>.meta.json uses that provenance (BJ-414)', () => {
    writeFileSync(join(dir, 'seed/sv/esco.txt'), 'Ombud\n');
    writeFileSync(
      join(dir, 'seed/sv/esco.meta.json'),
      JSON.stringify({
        source: 'ESCO',
        licence: 'CC-BY-4.0',
        url: 'https://esco.ec.europa.eu',
        retrieved: '2026-12-10',
      }),
    );
    const out = buildAll({
      seedDir: join(dir, 'seed'),
      lang: 'sv',
      inputs: { stad: ['stad', 'esco'] },
    });
    const meta = out.bundles[0]?.meta;
    expect(meta?.licence).toBe('CC-BY-4.0');
    expect(meta?.source).toBe('Fixture; ESCO');
    expect(meta?.retrieved).toBe('2026-12-10');
  });
});
