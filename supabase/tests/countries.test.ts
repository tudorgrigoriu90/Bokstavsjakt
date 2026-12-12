/**
 * BJ-425 · The country registry on the server.
 * - Parity: every country of packages/game-core/src/languages/<code>.json is the same row in
 *   public.languages (written by bj.register_language in the country's migration).
 * - Vectors: every packages/game-core/test-vectors/countries/<code>.json runs against the SQL
 *   rules, as it does against game-core. A file with a `definition` is a test-only country: it is
 *   registered here and exists in no migration.
 * A new country adds its files and edits nothing in this test.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COUNTRIES, localDateString } from '@bokstavsjakt/game-core';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

const CORE = join(__dirname, '..', '..', 'packages', 'game-core');
const REGISTRY_DIR = join(CORE, 'src', 'languages');
const VECTORS_DIR = join(CORE, 'test-vectors', 'countries');

interface Definition {
  code: string;
  order: number;
  enabled: boolean;
  flag: string;
  name: string;
  nameEn: string;
  uiLanguage: string;
  locale: string;
  timeZone: string;
  utcOffsetMinutes: number;
  alphabet: string[];
  defaultPool: string[];
  neverFold: string[];
  folding: Record<string, string>;
  articles: string[];
  profanityLists: string[];
  defaultCategories: string[];
  firstLetterArticle: string;
}
type Obj = Record<string, unknown>;
interface VectorFile {
  language: string;
  definition?: Definition;
  alphabet: string[];
  defaultPool: string[];
  cases: { name: string; input: Obj; expected: unknown }[];
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const registry = readdirSync(REGISTRY_DIR)
  .filter((f) => /^[a-z]{2}\.json$/.test(f))
  .map((f) => readJson<Definition>(join(REGISTRY_DIR, f)));
const vectorFiles = readdirSync(VECTORS_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => [f, readJson<VectorFile>(join(VECTORS_DIR, f))] as const);
const fixture = vectorFiles.map(([, v]) => v.definition).find((d) => d !== undefined) as Definition;

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  for (const [, v] of vectorFiles) {
    if (v.definition) await register(v.definition);
  }
});
afterAll(async () => {
  await db.close();
});

const register = (definition: unknown) =>
  db.sql('select bj.register_language($1::jsonb)', [JSON.stringify(definition)]);

async function one<T = unknown>(sql: string, params: unknown[] = []): Promise<T> {
  const rows = await db.sql<{ v: T }>(`select ${sql} as v`, params);
  return rows[0]?.v as T;
}

describe('registry parity (TS files = public.languages)', () => {
  it('has the same countries as game-core, in the same order, and nothing else in migrations', async () => {
    const fixtures = vectorFiles.flatMap(([, v]) => (v.definition ? [v.definition.code] : []));
    const rows = await db.sql<{ code: string }>(
      'select code from languages where code <> all ($1::text[]) order by sort_order',
      [fixtures],
    );
    expect(rows.map((r) => r.code)).toEqual(COUNTRIES.map((c) => c.code));
    expect(registry.map((d) => d.code).sort()).toEqual(COUNTRIES.map((c) => c.code).sort());
  });

  it.each(registry.map((d) => [d.code, d] as const))(
    '%s: the row is the registry file',
    async (code, d) => {
      const [row] = await db.sql<Obj>(
        `select locale, alphabet, default_pool, never_fold, articles, time_zone, sort_order,
                enabled, flag, name, name_en, ui_language, utc_offset_minutes, profanity_lists,
                default_categories, first_letter_article, definition = $2::jsonb as same_definition
           from languages where code = $1`,
        [code, JSON.stringify(d)],
      );
      expect(row).toEqual({
        locale: d.locale,
        alphabet: d.alphabet,
        default_pool: d.defaultPool,
        never_fold: d.neverFold,
        articles: d.articles,
        time_zone: d.timeZone,
        sort_order: d.order,
        enabled: d.enabled,
        flag: d.flag,
        name: d.name,
        name_en: d.nameEn,
        ui_language: d.uiLanguage,
        utc_offset_minutes: d.utcOffsetMinutes,
        profanity_lists: d.profanityLists,
        default_categories: d.defaultCategories,
        first_letter_article: d.firstLetterArticle,
        same_definition: true,
      });
      const folds = await db.sql<{ src: string; dst: string }>(
        'select src, dst from language_folds where lang = $1',
        [code],
      );
      expect(Object.fromEntries(folds.map((f) => [f.src, f.dst]))).toEqual(d.folding);
    },
  );

  it.each(registry.map((d) => [d.code, d] as const))(
    '%s: app language, profanity lists and default categories exist',
    async (code, d) => {
      const ui = await db.sql<{ code: string }>('select code from ui_languages');
      for (const l of [d.uiLanguage, ...d.profanityLists]) {
        expect(ui.map((r) => r.code)).toContain(l);
      }
      expect(await one('bj.profanity_market($1)', [code])).toEqual(d.profanityLists);
      const settings = await one<{ language: string; letters: string[]; categories: Obj[] | null }>(
        'bj.default_settings($1)',
        [code],
      );
      expect(settings.language).toBe(code);
      expect(settings.letters).toEqual(d.defaultPool);
      expect((settings.categories ?? []).map((c) => c.id)).toEqual(d.defaultCategories);
      expect(await one('bj.country_enabled($1)', [code])).toBe(d.enabled);
    },
  );

  it('no function on the server names a country: they read the registry (BJ-425)', async () => {
    const countries = [...COUNTRIES.map((c) => c.code), 'en'];
    const rows = await db.sql<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('bj', 'public')
          and p.prosrc ~ ('''(' || array_to_string($1::text[], '|') || ')''')
        order by 1`,
      [countries],
    );
    expect(rows.map((r) => r.name)).toEqual([]);
  });

  it('the default country is the first of the registry', async () => {
    expect(await one('bj.default_lang()')).toBe(COUNTRIES[0]?.code);
    expect(await one(`bj.p_lang('{}')`)).toBe(COUNTRIES[0]?.code);
  });

  it.each(registry.map((d) => [d.code, d] as const))(
    '%s: the calendar day is the same in SQL and game-core all year',
    async (code) => {
      // Every 6 hours for a year crosses both clock changes and every midnight.
      const start = Date.UTC(2026, 0, 1, 0, 30);
      const instants = Array.from({ length: 4 * 366 }, (_, i) =>
        new Date(start + i * 6 * 3_600_000).toISOString(),
      );
      const rows = await db.sql<{ at: string; day: string }>(
        `select t as at, bj.local_date(t::timestamptz, $2)::text as day
           from unnest($1::text[]) t`,
        [instants, code],
      );
      const country = COUNTRIES.find((c) => c.code === code);
      if (!country) throw new Error(`${code} is not in COUNTRIES`);
      const differing = rows.filter((r) => r.day !== localDateString(new Date(r.at), country));
      expect(differing).toEqual([]);
    },
  );
});

describe.each(vectorFiles)('test-vectors/countries/%s', (file, data) => {
  const lang = data.language;

  it('is named by its country code and has the alphabet and the default pool', async () => {
    expect(file).toBe(`${lang}.json`);
    const [row] = await db.sql('select alphabet, default_pool from languages where code = $1', [
      lang,
    ]);
    expect(row).toEqual({ alphabet: data.alphabet, default_pool: data.defaultPool });
  });

  it.each(data.cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    const i = c.input;
    const run = (): Promise<unknown> => {
      switch (i.op) {
        case 'normalize':
          return one('bj.normalize($1, $2)', [i.text, lang]);
        case 'firstLetter':
          return one('bj.starts_with_letter($1, $2, $3)', [i.answer, i.letter, lang]);
        case 'sameAnswer':
          return one('bj.is_same_answer($1, $2, $3)', [i.a, i.b, lang]);
        case 'localDate':
          return one('bj.local_date($1::timestamptz, $2)::text', [i.at, lang]);
        case 'validatePool':
          return one('bj.validate_pool($1::text[], $2) is null', [i.pool, lang]);
        default:
          throw new Error(`unknown op ${String(i.op)}`);
      }
    };
    expect(await run()).toEqual(c.expected);
  });
});

describe('a country that is registered but not listed (the test-only third country)', () => {
  const code = fixture.code;

  it('is disabled by default and can be listed per build with the flag country.<code>', async () => {
    expect(fixture.enabled).toBe(false);
    expect(await one('bj.country_enabled($1)', [code])).toBe(false);
    await db.sql(
      `update app_config set value = jsonb_set(value, array[$1], 'true') where key = 'flags'`,
      [`country.${code}`],
    );
    try {
      expect(await one('bj.country_enabled($1)', [code])).toBe(true);
      const me = await db.createUser();
      const config = await db.rpc<{ flags: Record<string, boolean> }>(me, 'get_app_config', {
        appVersion: '1.0.0',
      });
      expect(config.flags[`country.${code}`]).toBe(true);
    } finally {
      await db.sql(`update app_config set value = value - $1 where key = 'flags'`, [
        `country.${code}`,
      ]);
    }
    expect(await one('bj.country_enabled($1)', ['zz'])).toBe(false);
  });

  it('is accepted by the server all the same, so data of a hidden country stays valid', async () => {
    const me = await db.createUser();
    const profile = await db.rpc<{ settings: Obj }>(me, 'update_profile', {
      settings: { gameLanguage: code, uiLanguage: fixture.uiLanguage },
    });
    expect(profile.settings).toMatchObject({ gameLanguage: code, uiLanguage: fixture.uiLanguage });
    expect(await one('bj.p_lang($1::jsonb)', [JSON.stringify({ lang: code })])).toBe(code);
    const settings = await one<{ language: string; letters: string[] }>('bj.default_settings($1)', [
      code,
    ]);
    expect(settings.letters).toEqual(fixture.defaultPool);
    await expect(
      db.rpc(me, 'set_push_token', { token: 'ExponentPushToken[abc]', lang: fixture.uiLanguage }),
    ).resolves.toEqual({ ok: true });
  });

  it('a code that is not registered is refused everywhere', async () => {
    const me = await db.createUser();
    await expect(
      db.rpc(me, 'update_profile', { settings: { gameLanguage: 'zz' } }),
    ).rejects.toThrow('invalid_payload');
    await expect(db.rpc(me, 'update_profile', { settings: { uiLanguage: 'zz' } })).rejects.toThrow(
      'invalid_payload',
    );
    await expect(
      db.rpc(me, 'set_push_token', { token: 'ExponentPushToken[abc]', lang: 'zz' }),
    ).rejects.toThrow('invalid_payload');
    await expect(db.sql(`select bj.p_lang('{"lang": "zz"}')`)).rejects.toThrow('invalid_payload');
    expect(await one('bj.profanity_market($1)', ['zz'])).toEqual(COUNTRIES[0]?.profanityLists);
    expect(await one(`bj.local_date('2026-06-30T22:30:00Z', 'zz')::text`)).toBe(
      await one(`bj.local_date('2026-06-30T22:30:00Z', bj.default_lang())::text`),
    );
  });

  it('uses the profanity lists it names and only lists that exist as languages', async () => {
    expect(await one('bj.profanity_market($1)', [code])).toEqual(fixture.profanityLists);
    await expect(
      db.sql(`insert into profanity_terms (term, lang, mode) values ('abcabc', 'zz', 'word')`),
    ).rejects.toThrow(/profanity_terms_lang_fkey/);
  });

  it('the same profanity term may be on two lists', async () => {
    await db.sql(
      `insert into profanity_terms (term, lang, mode) values ('qqterm', 'sv', 'word'), ('qqterm', 'en', 'word')`,
    );
    await db.sql(`delete from profanity_terms where term = 'qqterm'`);
  });
});

describe('bj.register_language refuses bad data and leaves nothing behind', () => {
  const base = { ...fixture, code: 'zy', order: 98 };
  it.each([
    ['a code that is not two letters', { ...base, code: 'zyx' }, /two lower-case letters/],
    ['not an object', 'zy', /two lower-case letters/],
    ['a missing field', { ...base, flag: undefined }, /"flag" is missing/],
    ['a wrong type', { ...base, order: '7' }, /"order" is missing or has the wrong type/],
    ['a bad app language', { ...base, uiLanguage: 'eng' }, /two-letter codes/],
    ['a bad profanity list', { ...base, profanityLists: ['english'] }, /two-letter codes/],
    ['an unknown time zone', { ...base, timeZone: 'Europe/Atlantis' }, /unknown time zone/],
    ['an offset that is not the zone', { ...base, utcOffsetMinutes: 60 }, /EU summer time/],
    [
      'a zone without EU summer time',
      { ...base, timeZone: 'Asia/Tokyo', utcOffsetMinutes: 540 },
      /EU summer time/,
    ],
    ['an empty alphabet', { ...base, alphabet: [], defaultPool: [] }, /alphabet/],
    ['a two-character letter', { ...base, alphabet: ['ΑΒ'], defaultPool: ['ΑΒ'] }, /alphabet/],
    ['a repeated letter', { ...base, alphabet: ['Α', 'Α'], defaultPool: ['Α'] }, /alphabet/],
    ['a pool outside the alphabet', { ...base, defaultPool: ['A'] }, /defaultPool/],
    ['an empty pool', { ...base, defaultPool: [] }, /defaultPool/],
    ['a fold from two characters', { ...base, folding: { ab: 'c' } }, /one character/],
    ['an article with an accent', { ...base, articles: ['τό'] }, /comparison form/],
    ['an unknown article rule', { ...base, firstLetterArticle: 'article' }, /firstLetterArticle/],
    ['an order that is taken', { ...base, order: 1 }, /languages_sort_order_key/],
  ])('%s', async (_name, definition, message) => {
    await expect(register(definition)).rejects.toThrow(message);
    expect(await db.sql(`select 1 from languages where code in ('zy', 'zyx')`)).toEqual([]);
    expect(await db.sql(`select 1 from language_folds where lang = 'zy'`)).toEqual([]);
  });

  it('replaces a country when called again', async () => {
    await register({ ...base, folding: { é: 'e' }, articles: [] });
    await register({ ...base, name: 'Zyland', folding: { ß: 'ss' }, articles: [] });
    expect(await db.sql(`select name from languages where code = 'zy'`)).toEqual([
      { name: 'Zyland' },
    ]);
    expect(await db.sql(`select src, dst from language_folds where lang = 'zy'`)).toEqual([
      { src: 'ß', dst: 'ss' },
    ]);
    await db.sql(`delete from language_folds where lang = 'zy'`);
    await db.sql(`delete from languages where code = 'zy'`);
  });
});
