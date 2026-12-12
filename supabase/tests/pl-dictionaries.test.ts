import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dictionaryTypes, getDictionary, isKnownWord } from '@bokstavsjakt/content';
import type { DictionaryType } from '@bokstavsjakt/content';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-427: "known word" gives the same answer in the app and on the server for Polish answers.
 * Polish diacritics fold (OQ-95, OQ-210): "Łódź", "Lodz" and "ŁÓDŹ" are the same city.
 */
const SEED = readFileSync(join(__dirname, '..', 'seed', 'pl', 'dictionary_entries.sql'), 'utf8');

interface Case {
  dict: DictionaryType;
  answer: string;
  known: boolean;
}

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.admin((q) => q(SEED.replace(/^begin;$/m, '').replace(/^commit;$/m, '')));
});
afterAll(async () => {
  await db.close();
});

async function sqlKnown(cases: readonly Case[]): Promise<boolean[]> {
  const rows = await db.sql<{ known: boolean }>(
    `select coalesce(bj.normalize(c.answer, 'pl') <> ''
              and exists (select 1 from dictionary_entries d
                           where d.lang = 'pl' and d.dict = c.dict
                             and d.normalized = bj.normalize(c.answer, 'pl')), false) as known
       from rows from (jsonb_to_recordset($1::jsonb) as (dict text, answer text))
            with ordinality c (dict, answer, ord)
      order by c.ord`,
    [JSON.stringify(cases)],
  );
  return rows.map((r) => r.known);
}

describe('Polish lookup parity, TS ↔ SQL (BJ-427)', () => {
  const spelled: Case[] = [
    { dict: 'polsk-ort', answer: 'Łódź', known: true },
    { dict: 'polsk-ort', answer: 'lodz', known: true },
    { dict: 'polsk-ort', answer: 'ŁÓDŹ', known: true },
    { dict: 'polsk-ort', answer: 'Bielsko-Biała', known: true },
    { dict: 'wojewodztwo', answer: 'Świętokrzyskie', known: true },
    { dict: 'wojewodztwo', answer: 'swietokrzyskie', known: true },
    { dict: 'land', answer: 'Niemcy', known: true },
    { dict: 'land', answer: 'Deutschland', known: false },
    { dict: 'rzeka', answer: 'Wisła', known: true },
    { dict: 'fornamn', answer: 'Małgorzata', known: true },
    { dict: 'stad', answer: 'Zzqx', known: false },
  ];
  // A sample of every shipped Polish list, as the bundle stores it.
  const sampled: Case[] = dictionaryTypes('pl').flatMap((dict) =>
    getDictionary('pl', dict)
      .entries.filter((_, i) => i % 25 === 0)
      .map((answer) => ({ dict, answer, known: true })),
  );
  const cases = [...spelled, ...sampled];

  it('the cases agree with content isKnownWord', () => {
    expect(cases.filter((c) => isKnownWord('pl', c.dict, c.answer) !== c.known)).toEqual([]);
  });

  it('SQL gives the same result for every case', async () => {
    const got = await sqlKnown(cases);
    expect(cases.filter((c, i) => got[i] !== c.known)).toEqual([]);
  });
});
