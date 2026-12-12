import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DICTIONARY_TYPES, dictionaryTypes } from '@bokstavsjakt/content';
import { getLanguage } from '@bokstavsjakt/game-core';
import { BUNDLE_LANGS, parseSeedList, pipelineCountry, sqlSeedPath } from '../src/bundle';
import { DICT_INPUTS } from '../src/config';
import { readmePath } from '../src/readme';
import { buildAll, buildAllLanguages, bundlePath, staleFiles, writeOutputs } from '../src/run';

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
      sqlSeedPath('sv'),
    ]);
    expect(out.compressedBytes).toBeGreaterThan(0);
    expect(out.removed).toEqual({ stad: [], 'svensk-ort': [] });
  });

  it('keeps original spellings only for a country with displayForms (BJ-425)', () => {
    writeFileSync(join(dir, 'seed/sv/stad.txt'), 'Zürich\nLund\n');
    const plain = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs });
    expect(plain.bundles[0]?.display).toBeUndefined();
    const shown = buildAll({ seedDir: join(dir, 'seed'), lang: 'sv', inputs, displayForms: true });
    expect(shown.bundles[0]?.display).toEqual({ zurich: 'Zürich' });
    expect(shown.bundles[0]?.version).not.toBe(plain.bundles[0]?.version);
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
    writeFileSync(join(root, sqlSeedPath('sv')), 'changed');
    expect(staleFiles(root, out.files)).toEqual([sqlSeedPath('sv')]);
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

  it('builds every language with its own SQL seed and README (BJ-425)', () => {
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
      sqlSeedPath('sv'),
      readmePath('sv'),
      sqlSeedPath('ro'),
      readmePath('ro'),
    ]);
    const sql = out.files.get(sqlSeedPath('ro')) ?? '';
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'ro';");
    expect(sql).toContain("  ('ro', 'stad', 'brasov'),");
    // A country's seed replaces and holds only its own rows.
    expect(sql).not.toContain("'sv'");
    expect(sql.match(/^begin;$|^commit;$/gm)).toEqual(['begin;', 'commit;']);
    const sv = out.files.get(sqlSeedPath('sv')) ?? '';
    expect(sv).toContain("delete from public.dictionary_entries where lang = 'sv';");
    expect(sv).not.toContain("'ro'");
    expect(sv).toContain("  ('sv', 'svensk-ort', 'lund'),");
    const readme = out.files.get(readmePath('ro')) ?? '';
    expect(readme).toContain('# Romania (`ro`): data sources');
    expect(readme).toContain(
      '| `stad` | `pipeline/seed/ro/oras.txt` | Fixture | CC0-1.0 | none | 2026-12-09 | 2 | `supabase/seed/ro/dictionary_entries.sql` |',
    );
    expect(readme).not.toContain('pipeline/seed/sv/');
    expect(out.removed).toEqual({ 'sv/stad': [], 'sv/svensk-ort': [], 'ro/stad': [] });
  });

  it('skips a language without inputs and checks one budget over all of them', () => {
    const onlyRo = buildAllLanguages({ seedDir: join(dir, 'seed') }, { ro: byLang.ro });
    expect(onlyRo.bundles).toHaveLength(1);
    expect([...onlyRo.files.keys()]).toEqual([
      bundlePath('ro', 'stad'),
      sqlSeedPath('ro'),
      readmePath('ro'),
    ]);
    expect(() =>
      buildAllLanguages({ seedDir: join(dir, 'seed'), budgetBytes: 10 }, byLang),
    ).toThrow(/budget/);
  });

  it('lists the country migrations of a migrations directory in the README', () => {
    const migrations = join(dir, 'migrations');
    mkdirSync(migrations);
    for (const name of [
      '20270102000000_bj_country_ro_seasons.sql',
      '20270101000000_bj_country_ro_library.sql',
      '20270101000000_bj_country_sv_library.sql',
      '20270103000000_bj_other.sql',
    ]) {
      writeFileSync(join(migrations, name), '');
    }
    const out = buildAllLanguages(
      { seedDir: join(dir, 'seed'), migrationsDir: migrations },
      byLang,
    );
    const readme = out.files.get(readmePath('ro')) ?? '';
    expect(readme.match(/\d+_bj_country_[a-z]{2}_[a-z]+\.sql(?=`\])/g)).toEqual([
      '20270101000000_bj_country_ro_library.sql',
      '20270102000000_bj_country_ro_seasons.sql',
    ]);
    const without = buildAllLanguages({ seedDir: join(dir, 'seed') }, byLang);
    expect(without.files.get(readmePath('ro'))).not.toMatch(/\d_bj_country_ro_/);
    expect(without.files.get(readmePath('ro'))).toContain('No migration has such a name yet.');
  });

  it('names the Wikidata cache as a source when it is merged', () => {
    const wd = join(dir, 'wikidata/ro');
    mkdirSync(wd, { recursive: true });
    writeFileSync(join(wd, 'stad.txt'), 'Cluj-Napoca\n');
    writeFileSync(join(wd, 'retrieved.txt'), '2026-12-10\n');
    const out = buildAllLanguages(
      { seedDir: join(dir, 'seed'), wikidataDir: join(dir, 'wikidata') },
      byLang,
    );
    expect(out.files.get(readmePath('ro'))).toContain(
      '| `stad` | `pipeline/.cache/wikidata/ro/stad.txt` | Wikidata (Romanian labels via SPARQL) | CC0-1.0 | <https://www.wikidata.org> | 2026-12-10 | 1 |',
    );
  });
});

describe('shipped dictionaries', () => {
  const repo = join(__dirname, '../..');
  const out = buildAllLanguages({
    seedDir: join(repo, 'pipeline/seed'),
    migrationsDir: join(repo, 'supabase/migrations'),
  });

  it('configures every dictionary type in some language, and what content ships', () => {
    // Every country with a pipeline module (BJ-425): a new country may add its own types (BJ-439).
    const all = new Set(BUNDLE_LANGS.flatMap((lang) => Object.keys(DICT_INPUTS[lang])));
    expect([...all].sort()).toEqual([...DICTIONARY_TYPES].sort());
    for (const lang of BUNDLE_LANGS) {
      expect(Object.keys(DICT_INPUTS[lang]).sort()).toEqual(dictionaryTypes(lang).sort());
    }
  });

  it('builds one language from its configured inputs by default', () => {
    const ro = buildAll({ seedDir: join(repo, 'pipeline/seed'), lang: 'ro' });
    expect(ro.bundles.map((b) => b.dict).sort()).toEqual(dictionaryTypes('ro').sort());
  });

  it('replaces both languages in the SQL seed', () => {
    const sql = (out.files.get(sqlSeedPath('ro')) ?? '') + (out.files.get(sqlSeedPath('sv')) ?? '');
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'ro';");
    expect(sql).toContain("delete from public.dictionary_entries where lang = 'sv';");
  });

  it('committed bundles and SQL seed are up to date (run `npm run build -w @bokstavsjakt/pipeline`)', () => {
    expect(staleFiles(repo, out.files)).toEqual([]);
  });

  it('writes one SQL seed and one README per country, and nothing shared (BJ-425)', () => {
    const seeds = [...out.files.keys()].filter((path) => path.startsWith('supabase/seed/'));
    expect(seeds).toEqual(BUNDLE_LANGS.flatMap((lang) => [sqlSeedPath(lang), readmePath(lang)]));
    expect(sqlSeedPath('sv')).toBe('supabase/seed/sv/dictionary_entries.sql');
    expect(readmePath('sv')).toBe('supabase/seed/sv/README.md');
    expect(existsSync(join(repo, 'supabase/seed/dictionary_entries.sql'))).toBe(false);
    for (const lang of BUNDLE_LANGS) {
      const rows = (out.files.get(sqlSeedPath(lang)) ?? '').match(/^ {2}\('[a-z]{2}', /gm) ?? [];
      expect(new Set(rows)).toEqual(new Set([`  ('${lang}', `]));
      expect(rows.length).toBe(
        out.bundles.filter((b) => b.lang === lang).reduce((n, b) => n + b.entries.length, 0),
      );
    }
  });

  describe.each(BUNDLE_LANGS)('the data-source README of %s', (lang) => {
    const readme = out.files.get(readmePath(lang)) ?? '';
    const loadedBy = `\`${sqlSeedPath(lang)}\``;

    it('names the country and has a row per bundle and per seed list that feeds it', () => {
      expect(readme).toContain(`# ${getLanguage(lang).nameEn} (\`${lang}\`): data sources`);
      for (const bundle of out.bundles.filter((b) => b.lang === lang)) {
        const { meta } = bundle;
        expect(readme).toContain(
          `| \`${bundle.dict}\` | bundle \`${bundlePath(lang, bundle.dict)}\` | `,
        );
        expect(readme).toContain(
          ` | ${meta.licence} | ${meta.url === null ? 'none' : `<${meta.url}>`} | ${meta.retrieved} | ${meta.count} | ${loadedBy} |`,
        );
        for (const list of DICT_INPUTS[lang][bundle.dict] ?? []) {
          const file = `pipeline/seed/${lang}/${list}.txt`;
          const count = parseSeedList(readFileSync(join(repo, file), 'utf8')).length;
          const row = readme
            .split('\n')
            .find((line) => line.startsWith(`| \`${bundle.dict}\` | \`${file}\` | `));
          expect(row).toBeDefined();
          expect(row).toContain(` | ${count} | ${loadedBy} |`);
        }
      }
    });

    it('says which migration loads the library, seasons, profanity list and country row', () => {
      const { serverData } = pipelineCountry(lang);
      for (const what of ['Country row', 'Category library', 'Seasonal sets', 'Profanity list']) {
        expect(readme).toMatch(new RegExp(`^\\| ${what} `, 'm'));
      }
      for (const data of Object.values(serverData)) {
        for (const file of data.migrations) {
          expect(readme).toContain(`[\`${file}\`](../../migrations/${file})`);
        }
      }
    });

    it('says how to regenerate and how to apply it, with links that resolve', () => {
      expect(readme).toContain('## How to regenerate');
      expect(readme).toContain('npm run build -w @bokstavsjakt/pipeline');
      expect(readme).toContain('## How to apply to the live project');
      const links = [...readme.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1] as string);
      expect(links).toContain('../../../docs/adr/0004-environments.md');
      expect(links).toContain('../../../docs/runbooks/supabase-restore.md');
      const broken = links.filter(
        (link) => !existsSync(join(repo, dirname(readmePath(lang)), link)),
      );
      expect(broken).toEqual([]);
    });
  });

  it('the READMEs are formatted as prettier wants them', () => {
    // The committed files equal the generated ones (the stale check above).
    const prettier = join(repo, 'node_modules/prettier/bin/prettier.cjs');
    expect(() =>
      execFileSync(process.execPath, [prettier, '--check', ...BUNDLE_LANGS.map(readmePath)], {
        cwd: repo,
        stdio: 'pipe',
      }),
    ).not.toThrow();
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
