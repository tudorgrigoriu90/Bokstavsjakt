/**
 * BJ-116 · SQL parity with packages/game-core: every case of every shared JSON vector file runs
 * against the bj.* SQL implementation. New cases in a known file become SQL tests automatically;
 * a vector file without an SQL runner shows up as a todo (it never breaks the build).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';
import ro from '../../packages/game-core/src/languages/ro.json';
import sv from '../../packages/game-core/src/languages/sv.json';

const VECTORS_DIR = join(__dirname, '..', '..', 'packages', 'game-core', 'test-vectors');

interface VectorCase {
  name: string;
  input: unknown;
  expected: unknown;
}
interface VectorFile {
  language?: string;
  cases: VectorCase[];
}

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

async function one(sql: string, params: unknown[]): Promise<unknown> {
  const rows = await db.sql<{ v: unknown }>(`select ${sql} as v`, params);
  return rows[0]?.v;
}

type Runner = (input: unknown, lang: string) => Promise<unknown>;
type Obj = Record<string, unknown>;

/** SQL counterpart per vector file. */
const RUNNERS: Record<string, Runner> = {
  'normalize.json': (input, lang) => one('bj.normalize($1, $2)', [input, lang]),
  'same-answer.json': (input, lang) => {
    const { a, b } = input as Obj;
    return one('bj.is_same_answer($1, $2, $3)', [a, b, lang]);
  },
  'first-letter.json': (input, lang) => {
    const { answer, letter } = input as Obj;
    return one('bj.starts_with_letter($1, $2, $3)', [answer, letter, lang]);
  },
  'answer.json': (input, lang) => {
    const i = input as Obj;
    if (i.op === 'sanitize') return one('bj.sanitize_answer($1)', [i.text]);
    if (i.op === 'autoInvalidReason') {
      return one('bj.auto_invalid_reason($1, $2, $3)', [i.answer, i.letter, lang]);
    }
    throw new Error(`unknown op ${String(i.op)}`);
  },
  'grouping.json': (input, lang) => one('bj.group_duplicates($1::text[], $2)', [input, lang]),
  'validity.json': (input) => {
    const i = input as Obj;
    return one('bj.decide_validity($1, $2::text[], $3::text[], $4, $5)', [
      i.authorId,
      i.activePlayerIds,
      i.reporterIds,
      i.autoInvalid,
      i.hostOverride,
    ]);
  },
  'scoring.json': (input, lang) => {
    const i = input as Obj;
    if (i.op === 'scoreCategory') {
      return one('bj.score_category($1::jsonb, $2, $3)', [
        JSON.stringify(i.answers),
        i.soleSurvivorBonus,
        lang,
      ]);
    }
    if (i.op === 'totals') return one('bj.sum_rows($1::jsonb)', [JSON.stringify(i.rows)]);
    if (i.op === 'rank') return one('bj.rank_players($1::jsonb)', [JSON.stringify(i.players)]);
    throw new Error(`unknown op ${String(i.op)}`);
  },
  'settings.json': (input) => {
    const i = input as Obj;
    return one('bj.check_settings($1::jsonb, $2::jsonb)', [
      JSON.stringify(i.settings),
      JSON.stringify(i.context),
    ]);
  },
  'state-machine.json': (input) => {
    const i = input as Obj;
    return one('bj.next_state($1, $2, $3::jsonb)', [i.state, i.event, JSON.stringify(i.ctx)]);
  },
  'stop-rule.json': (input) => {
    const i = input as Obj;
    return one('bj.can_press_stop($1, $2, $3)', [i.rule, i.filled, i.total]);
  },
  // Romanian vectors (BJ-354): one file with normalize, firstLetter and sameAnswer cases.
  'ro.json': (input, lang) => {
    const i = input as Obj;
    if (i.op === 'normalize') return one('bj.normalize($1, $2)', [i.text, lang]);
    if (i.op === 'firstLetter') {
      return one('bj.starts_with_letter($1, $2, $3)', [i.answer, i.letter, lang]);
    }
    return one('bj.is_same_answer($1, $2, $3)', [i.a, i.b, lang]);
  },
  'alphabet.json': async (input, lang) => {
    const i = input as Obj;
    if (i.op === 'alphabet') return one('(select alphabet from languages where code = $1)', [lang]);
    if (i.op === 'defaultPool') {
      return one('(select default_pool from languages where code = $1)', [lang]);
    }
    if (i.op === 'validatePool') return one('bj.validate_pool($1::text[], $2)', [i.pool, lang]);
    throw new Error(`unknown op ${String(i.op)}`);
  },
};

const files = readdirSync(VECTORS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

describe('shared JSON test vectors (SQL side)', () => {
  it('finds the vector files', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    const runner = RUNNERS[file];
    if (!runner) {
      it.todo(`${file}: no SQL runner yet`);
      continue;
    }
    const data = JSON.parse(readFileSync(join(VECTORS_DIR, file), 'utf8')) as VectorFile;
    describe(file, () => {
      it.each(data.cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
        expect(await runner(c.input, data.language ?? 'sv')).toEqual(c.expected);
      });
    });
  }
});

describe('language data parity', () => {
  it.each([
    ['sv', sv],
    ['ro', ro],
  ] as const)('languages/language_folds equal game-core languages/%s.json', async (code, def) => {
    const [lang] = await db.sql(
      `select locale, alphabet, default_pool, never_fold, articles from languages where code = $1`,
      [code],
    );
    expect(lang).toEqual({
      locale: def.locale,
      alphabet: def.alphabet,
      default_pool: def.defaultPool,
      never_fold: def.neverFold,
      articles: def.articles,
    });
    const folds = await db.sql<{ src: string; dst: string }>(
      `select src, dst from language_folds where lang = $1`,
      [code],
    );
    expect(Object.fromEntries(folds.map((f) => [f.src, f.dst]))).toEqual(def.folding);
  });

  it('never folds å, ä, ö', async () => {
    expect(await one(`bj.normalize('ÅÄÖ åäö')`, [])).toBe('åäö åäö');
  });
});

describe('typo rule and scoring', () => {
  it('tolerated_typo: one adjacent swap or one Å/Ä/Ö typed as A/O (BJ-378)', async () => {
    expect(await one(`bj.tolerated_typo('', 'abc')`, [])).toBe(false);
    expect(await one(`bj.tolerated_typo('göteborg', 'götebrog')`, [])).toBe(true);
    expect(await one(`bj.tolerated_typo('göteborg', 'goteborg')`, [])).toBe(true);
    expect(await one(`bj.tolerated_typo('island', 'irland')`, [])).toBe(false);
    expect(await one(`bj.tolerated_typo('abcd', 'badc')`, [])).toBe(false);
    expect(await one(`bj.tolerated_typo('abcd', 'bcda')`, [])).toBe(false);
  });

  it('scores 10 unique, 5 shared, 0 invalid in one pass (PRD §6.7)', async () => {
    const answers = ['Örebro', 'Ölstad', 'örebro', '', 'Östersund'].map((text, i) => ({
      text,
      valid: i !== 4,
    }));
    expect(
      await one('bj.score_category($1::jsonb, false)', [JSON.stringify(answers)]),
    ).toMatchObject({ points: [5, 10, 5, 0, 0] });
  });
});
