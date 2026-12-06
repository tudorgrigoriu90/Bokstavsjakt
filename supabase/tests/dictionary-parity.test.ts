import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DICTIONARY_TYPES, getDictionary, isKnownWord } from '@bokstavsjakt/content';
import type { DictionaryType } from '@bokstavsjakt/content';
import vectors from '../../packages/content/test-vectors/dictionary-lookup.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-211 AC3 / OQ-65: "✓ Känt ord" gives the same answer in the app (content `isKnownWord`) and
 * on the server (`bj.normalize` + `public.dictionary_entries`, as get_review and the daily
 * challenge use it). The cases are the shared vectors generated from the content bundles.
 */
const SEED = readFileSync(join(__dirname, '..', 'seed', 'dictionary_entries.sql'), 'utf8');

interface Case {
  dict: DictionaryType;
  answer: string;
  known: boolean;
}

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  // The seed is one transaction of its own; the harness already wraps every call in one.
  await db.admin((q) => q(SEED.replace(/^begin;$/m, '').replace(/^commit;$/m, '')));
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

  it('dictionary_entries holds exactly the bundle entries, in code-point order', async () => {
    const rows = await db.sql<{ dict: string; entries: string[] }>(
      `select dict, array_agg(normalized order by normalized collate "C") as entries
         from dictionary_entries where lang = 'sv'
        group by dict order by dict collate "C"`,
    );
    const expected = [...DICTIONARY_TYPES]
      .sort()
      .map((dict) => ({ dict, entries: [...getDictionary('sv', dict).entries] }));
    expect(rows).toEqual(expected);
  });
});
