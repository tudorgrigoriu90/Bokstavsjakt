// Tests for scripts/gen-countries.mjs (BJ-425): the generated country indexes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generate,
  inRegistryOrder,
  readCountries,
  registerLanguageSql,
  registerMigrationSql,
  staleFiles,
  webLanguages,
} from '../gen-countries.mjs';
import { countryJson, legalPage, registryPath, tree } from './helpers/tree.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));

test('the committed generated files are up to date', async () => {
  assert.deepEqual(staleFiles(repo, await generate(repo)), []);
});

/**
 * Three countries; registry order is bb, aa, cc. `bb` has everything, `aa` has content and
 * registered web pages that are not written yet, `cc` has only app text.
 */
const fixture = (t, files = {}) =>
  tree(t, {
    '.prettierrc.json': readFileSync(join(repo, '.prettierrc.json'), 'utf8'),
    [registryPath('aa')]: countryJson('aa', 2, {
      web: { privacy: 'aa-privacy.html', terms: 'aa-terms.html' },
    }),
    [registryPath('bb')]: countryJson('bb', 1, {
      enabled: true,
      web: { privacy: 'bb-privacy.html', terms: 'bb-terms.html' },
    }),
    [registryPath('cc')]: countryJson('cc', 3),
    'packages/game-core/src/languages/index.ts': '',
    'packages/content/data/dictionary-order.json': '["stad", "djur"]',
    'packages/content/src/aa/index.ts': '',
    'packages/content/src/bb/index.ts': '',
    'packages/content/src/index.ts': '',
    'packages/content/profanity/aa.json': '{}',
    'packages/content/profanity/bb.json': '{}',
    'packages/content/profanity/en.json': '{}',
    'packages/content/dictionaries/aa/djur.json': '{}',
    'packages/content/dictionaries/aa/stad.json': '{}',
    'packages/content/dictionaries/aa/new-type.json': '{}',
    'pipeline/src/countries/bb.ts': '',
    'app/src/i18n/bb.ts': '',
    'app/src/i18n/cc.ts': '',
    'app/src/i18n/en.ts': '',
    'app/src/i18n/index.ts': '',
    'supabase/functions/_shared/push-text/bb.ts': '',
    'supabase/functions/_shared/push-text/en.ts': '',
    'supabase/functions/_shared/push-text/types.ts': '',
    'web/privacy.html': legalPage({ lang: 'en', name: 'English', english: null }),
    'web/terms.html': legalPage({ lang: 'en', name: 'English', kind: 'terms', english: null }),
    'web/bb-privacy.html': legalPage({ lang: 'bb', name: 'Ββ' }),
    'web/bb-terms.html': legalPage({ lang: 'bb', name: 'Ββ', kind: 'terms' }),
    ...files,
  });

test('readCountries sorts by "order" and rejects a wrong code or a shared order', (t) => {
  const root = fixture(t);
  assert.deepEqual(
    readCountries(root).map((c) => c.code),
    ['bb', 'aa', 'cc'],
  );
  writeFileSync(join(root, registryPath('cc')), countryJson('cc', 2));
  assert.throws(() => readCountries(root), /aa and cc share "order" 2/);
  writeFileSync(join(root, registryPath('cc')), countryJson('xx', 3));
  assert.throws(() => readCountries(root), /cc\.json: "code" must be "cc"/);
});

test('inRegistryOrder keeps English after the first country and puts other languages last', () => {
  const registry = ['bb', 'aa', 'cc'];
  assert.deepEqual(inRegistryOrder(['aa', 'bb', 'cc', 'en'], registry), ['bb', 'en', 'aa', 'cc']);
  assert.deepEqual(inRegistryOrder(['zz', 'en', 'cc', 'dd'], registry), ['en', 'cc', 'dd', 'zz']);
});

test('the indexes list a third country in registry order, and only where it has files', async (t) => {
  const root = fixture(t);
  const files = await generate(root);
  const has = (file, text) => {
    assert.ok(files.get(file)?.includes(text), `${file} lacks ${text}:\n${files.get(file)}`);
  };
  has(
    'packages/game-core/src/languages/registry.gen.ts',
    "LANGUAGE_CODES = ['bb', 'aa', 'cc'] as const",
  );
  has('packages/content/src/countries.gen.ts', "CONTENT_LANGS = ['bb', 'aa'] as const");
  has(
    'packages/content/src/profanity-lists.gen.ts',
    "PROFANITY_LIST_LANGS = ['bb', 'en', 'aa'] as const",
  );
  has(
    'packages/content/src/dictionaries.gen.ts',
    "DICTIONARY_TYPES = ['stad', 'djur', 'new-type'] as const",
  );
  has('packages/content/src/dictionaries.gen.ts', "DICTIONARY_LANGS = ['bb', 'aa'] as const");
  has('pipeline/src/countries/index.gen.ts', "BUNDLE_LANGS = ['bb'] as const");
  has('app/src/i18n/languages.gen.ts', "UI_LANGUAGE_CODES = ['bb', 'en', 'cc'] as const");
  has(
    'supabase/functions/_shared/push-text/index.gen.ts',
    "import { text as bb } from './bb.ts';\nimport { text as en } from './en.ts';\nimport type",
  );
  assert.equal(files.get('packages/content/src/countries.gen.ts')?.includes('cc'), false);
  assert.equal(files.get('pipeline/src/countries/index.gen.ts')?.includes('aa'), false);
});

test('the site language list has the languages whose pages exist, English after the first', async (t) => {
  const root = fixture(t);
  const bb = { lang: 'bb', name: 'Ββ', privacy: 'bb-privacy.html', terms: 'bb-terms.html' };
  const en = { lang: 'en', name: 'English', privacy: 'privacy.html', terms: 'terms.html' };
  assert.deepEqual(webLanguages(root), [bb, en]);
  const text = (await generate(root)).get('web/assets/languages.gen.js') ?? '';
  assert.match(text, /^\/\/ GENERATED by scripts\/gen-countries\.mjs/);
  assert.match(text, /export const LANGUAGES = \[\n {2}\{ lang: 'bb', name: 'Ββ', privacy: /);
  assert.equal(text.includes('aa-privacy'), false);

  // Once the pages of `aa` are written it is listed, in registry order.
  for (const kind of ['privacy', 'terms']) {
    writeFileSync(join(root, `web/aa-${kind}.html`), legalPage({ lang: 'aa', name: 'Aa', kind }));
  }
  assert.deepEqual(
    webLanguages(root).map((l) => l.lang),
    ['bb', 'en', 'aa'],
  );
  // A page that does not say what its language is called cannot be listed.
  writeFileSync(join(root, 'web/aa-privacy.html'), '<html lang="aa"></html>');
  assert.throws(() => webLanguages(root), /web\/aa-privacy\.html: .*data-language-name/);
});

test('two countries with one app language share their pages or it is an error', (t) => {
  const web = { privacy: 'bb-privacy.html', terms: 'bb-terms.html' };
  const root = fixture(t, {
    [registryPath('cc')]: countryJson('cc', 3, { uiLanguage: 'bb', web }),
  });
  assert.deepEqual(
    webLanguages(root).map((l) => l.lang),
    ['bb', 'en'],
  );
  writeFileSync(
    join(root, registryPath('cc')),
    countryJson('cc', 3, { uiLanguage: 'bb', web: { ...web, terms: 'cc-terms.html' } }),
  );
  assert.throws(() => webLanguages(root), /cc\.json: "web" differs from the pages of "bb"/);
});

test('generate refuses content or pipeline files of a country the registry does not have', async (t) => {
  const root = fixture(t, { 'pipeline/src/countries/qq.ts': '' });
  await assert.rejects(generate(root), /pipeline\/src\/countries: no .*qq\.json/);
});

test('staleFiles names the generated files that are missing or differ', async (t) => {
  const root = fixture(t);
  const files = await generate(root);
  assert.equal(staleFiles(root, files).length, files.size);
  for (const [file, text] of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  assert.deepEqual(staleFiles(root, files), []);
  // The generated files are not inputs: a second run gives the same result.
  assert.deepEqual(staleFiles(root, await generate(root)), []);
  rmSync(join(root, 'web/assets/languages.gen.js'));
  writeFileSync(join(root, 'pipeline/src/countries/index.gen.ts'), 'old');
  assert.deepEqual(staleFiles(root, files), [
    'pipeline/src/countries/index.gen.ts',
    'web/assets/languages.gen.js',
  ]);
});

/** The JSON between the dollar quotes of the statement, parsed. */
function registered(sql) {
  const m = /^select bj\.register_language\((\$[a-z0-9]+\$)\n([\s\S]*)\n\1::jsonb\);\n$/.exec(sql);
  assert.ok(m, sql);
  assert.equal(m[2].includes(m[1]), false, 'the quote tag must not occur in the JSON');
  return JSON.parse(m[2]);
}

test('registerLanguageSql round-trips the definition', () => {
  const definition = { code: 'el', name: 'Ελλάδα', folding: { ά: 'α' }, quote: "it's", n: 1 };
  const sql = registerLanguageSql(definition);
  assert.match(sql, /^select bj\.register_language\(\$country\$\n/);
  assert.deepEqual(registered(sql), definition);
});

test('registerLanguageSql cannot be broken out of with its own quote tag', () => {
  const definition = { code: 'xx', name: "$country$::jsonb); drop table x; --$country1$ $$ '" };
  const sql = registerLanguageSql(definition);
  assert.deepEqual(registered(sql), definition);
});

test('registerMigrationSql is a whole migration: header, statement, lockdown', () => {
  const definition = { code: 'el', nameEn: 'Greece', name: 'Ελλάδα' };
  const sql = registerMigrationSql(definition);
  const [header, statement] = sql.split('\n\n');
  assert.match(
    header ?? '',
    /^-- Greece \(el\): .*\n-- packages\/game-core\/src\/languages\/el\.json/,
  );
  assert.match(header ?? '', /node scripts\/gen-countries\.mjs --sql el/);
  assert.deepEqual(registered(`${statement}\n`), definition);
  assert.ok(sql.endsWith('$country$::jsonb);\n\ncall bj.lockdown();\n'));
});

test('the command prints the migration for a country and fails for an unknown one', () => {
  const script = join(repo, 'scripts/gen-countries.mjs');
  const sql = execFileSync(process.execPath, [script, '--sql', 'sv']).toString();
  assert.equal(sql, registerMigrationSql(readCountries(repo)[0]?.definition ?? {}));
  assert.equal(registered(`${sql.split('\n\n')[1]}\n`).code, 'sv');
  assert.throws(
    () => execFileSync(process.execPath, [script, '--sql', 'qq'], { stdio: 'pipe' }),
    /unknown country "qq"/,
  );
});
