import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENT_LANGS, dictionaryTypes, getDictionary, isKnownWord } from '@bokstavsjakt/content';
import type { DictionaryType } from '@bokstavsjakt/content';
import vectors from '../../packages/content/test-vectors/dictionary-lookup.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-211 AC3 / OQ-65: "✓ Känt ord" gives the same answer in the app (content `isKnownWord`) and
 * on the server (`bj.normalize` + `public.dictionary_entries`, as get_review and the daily
 * challenge use it). The cases are the shared vectors generated from the content bundles.
 */
// Every country has its own seed, `seed/<code>/dictionary_entries.sql` (BJ-425).
const SEED_DIR = join(__dirname, '..', 'seed');
const SEEDS = readdirSync(SEED_DIR)
  .map((code) => join(SEED_DIR, code, 'dictionary_entries.sql'))
  .filter((file) => existsSync(file))
  .map((file) => readFileSync(file, 'utf8'));

interface Case {
  dict: DictionaryType;
  answer: string;
  known: boolean;
}

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  // A seed is one transaction of its own; the harness already wraps every call in one.
  for (const seed of SEEDS) {
    await db.admin((q) => q(seed.replace(/^begin;$/m, '').replace(/^commit;$/m, '')));
  }
});
afterAll(async () => {
  await db.close();
});

/** The server-side lookup for every case in one round trip, in input order. */
async function sqlKnown(lang: string, cases: readonly Case[]): Promise<boolean[]> {
  const rows = await db.sql<{ known: boolean }>(
    `select coalesce(bj.normalize(c.answer, $1) <> ''
              and exists (select 1 from dictionary_entries d
                           where d.lang = $1 and d.dict = c.dict
                             and d.normalized = bj.normalize(c.answer, $1)), false) as known
       from rows from (jsonb_to_recordset($2::jsonb) as (dict text, answer text))
            with ordinality c (dict, answer, ord)
      order by c.ord`,
    [lang, JSON.stringify(cases)],
  );
  return rows.map((r) => r.known);
}

describe('dictionary lookup parity, TS ↔ SQL (BJ-211, OQ-65)', () => {
  const cases = vectors.cases as unknown as Case[];

  it('the vectors cover known and unknown answers', () => {
    expect(cases.length).toBeGreaterThanOrEqual(1000);
    expect(cases.some((c) => c.known)).toBe(true);
    expect(cases.some((c) => !c.known)).toBe(true);
  });

  it('the vectors still match the content bundles', () => {
    const lang = vectors.lang as 'sv';
    expect(cases.filter((c) => isKnownWord(lang, c.dict, c.answer) !== c.known)).toEqual([]);
  });

  it('SQL gives the same result for every vector', async () => {
    const got = await sqlKnown(vectors.lang, cases);
    const mismatches = cases.filter((c, i) => got[i] !== c.known);
    expect(mismatches).toEqual([]);
    expect(got).toHaveLength(cases.length);
  });

  it.each(CONTENT_LANGS)(
    'dictionary_entries holds exactly the %s bundle entries, in code-point order',
    async (lang) => {
      const rows = await db.sql<{ dict: string; entries: string[] }>(
        `select dict, array_agg(normalized order by normalized collate "C") as entries
           from dictionary_entries where lang = $1
          group by dict order by dict collate "C"`,
        [lang],
      );
      const expected = [...dictionaryTypes(lang)]
        .sort()
        .map((dict) => ({ dict, entries: [...getDictionary(lang, dict).entries] }));
      expect(rows).toEqual(expected);
    },
  );
});

describe('Romanian lookup parity, TS ↔ SQL (BJ-355, OQ-69)', () => {
  // Diacritics are optional in Romanian answers: "Brașov", "Brasov" and "BRAŞOV" (cedilla) match.
  const spelled: Case[] = [
    { dict: 'rumansk-ort', answer: 'Brașov', known: true },
    { dict: 'rumansk-ort', answer: 'brasov', known: true },
    { dict: 'rumansk-ort', answer: 'BRAŞOV', known: true },
    { dict: 'judet', answer: 'Timiș', known: true },
    { dict: 'judet', answer: 'Vâlcea', known: true },
    { dict: 'judet', answer: 'valcea', known: true },
    { dict: 'land', answer: 'Suedia', known: true },
    { dict: 'land', answer: 'Sverige', known: false },
    { dict: 'stad', answer: 'Zzqx', known: false },
  ];
  // A sample of every shipped Romanian list, as the bundle stores it.
  const sampled: Case[] = dictionaryTypes('ro').flatMap((dict) =>
    getDictionary('ro', dict)
      .entries.filter((_, i) => i % 25 === 0)
      .map((answer) => ({ dict, answer, known: true })),
  );
  const cases = [...spelled, ...sampled];

  it('the cases agree with content isKnownWord', () => {
    expect(cases.filter((c) => isKnownWord('ro', c.dict, c.answer) !== c.known)).toEqual([]);
  });

  it('SQL gives the same result for every case', async () => {
    const got = await sqlKnown('ro', cases);
    expect(cases.filter((c, i) => got[i] !== c.known)).toEqual([]);
  });
});
