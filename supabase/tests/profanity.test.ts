import { PROFANITY_LISTS, buildProfanityExport, containsProfanity } from '@bokstavsjakt/content';
import vectors from '../../packages/content/test-vectors/profanity.json';
import exported from '../../packages/content/data/profanity.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

describe('profanity data parity with packages/content (BJ-230)', () => {
  it('the generated export in the repo is current', () => {
    expect(buildProfanityExport()).toEqual(exported);
  });

  it('profanity_terms holds exactly the content terms with the same modes and patterns', async () => {
    const rows = await db.sql<{ lang: string; term: string; mode: string; pattern: string }>(
      'select lang, term, mode, pattern from profanity_terms order by lang collate "C", term collate "C"',
    );
    const expected = exported.terms
      .map(({ lang, term, mode, pattern }) => ({ lang, term, mode, pattern }))
      .sort((a, b) => a.lang.localeCompare(b.lang) || (a.term < b.term ? -1 : 1));
    expect(rows).toEqual(expected);
  });

  it('the allow-list holds the content allow skeletons per list language', async () => {
    const rows = await db.sql<{ lang: string; skeleton: string }>(
      'select lang, skeleton from profanity_allow order by lang collate "C", skeleton collate "C"',
    );
    const expected = exported.allow
      .map(({ lang, skeleton }) => ({ lang, skeleton }))
      .sort((a, b) =>
        a.lang < b.lang ? -1 : a.lang > b.lang ? 1 : a.skeleton < b.skeleton ? -1 : 1,
      );
    expect(rows).toEqual(expected);
  });

  it('terms must be skeletons (letters only)', async () => {
    await expect(db.sql(`insert into profanity_terms (term) values ('a.b')`)).rejects.toThrow(
      /profanity_terms_skeleton/,
    );
  });
});

describe('profanity test vectors (shared with packages/content)', () => {
  it.each(vectors.cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    const [r] = await db.sql<{ profane: boolean; contains: boolean; masked: string; m: string }>(
      `select bj.is_profane($1) as profane, bj.contains_profanity($1) as contains,
              bj.mask_profanity($1, 'sv') as masked, bj.mask_profanity($1) as m`,
      [c.input],
    );
    expect(r).toEqual({ profane: c.profane, contains: c.profane, masked: c.masked, m: c.masked });
  });

  it('null text is clean and stays null', async () => {
    const [r] = await db.sql(
      `select bj.is_profane(null) as p, bj.mask_profanity(null) as m, bj.contains_profanity(null) as c`,
    );
    expect(r).toEqual({ p: false, m: null, c: false });
  });

  it('skeletons map leetspeak and give 1 two readings', async () => {
    const [r] = await db.sql(
      `select bj.profanity_skeletons('F.Ü.C.K!') as a, bj.profanity_skeletons('1337') as b`,
    );
    expect(r).toEqual({ a: ['fuck'], b: ['ieet', 'leet'] });
  });

  it('extra terms added by an operator are matched too', async () => {
    await db.sql(`insert into profanity_terms (term, lang, mode) values ('skitord', 'sv', 'word')`);
    const [r] = await db.sql(`select bj.mask_profanity('ett SKITORD!') as m`);
    expect(r).toEqual({ m: 'ett ****' });
    await db.sql(`delete from profanity_terms where term = 'skitord'`);
  });

  it('a non-sv market uses its own list plus English', async () => {
    const [r] = await db.sql(
      `select bj.is_profane('fitta', 'ro') as sv_term, bj.is_profane('fuck', 'ro') as en_term`,
    );
    expect(r).toEqual({ sv_term: false, en_term: true });
  });

  it('the Romanian market flags Romanian terms with or without diacritics (BJ-355)', async () => {
    const [r] = await db.sql(
      `select bj.is_profane('Ce pizdă!', 'ro') as ro, bj.is_profane('ce pizda', 'ro') as plain,
              bj.is_profane('pizdă', 'sv') as in_sv, bj.mask_profanity('o țărfă aici', 'ro') as masked`,
    );
    expect(r).toEqual({ ro: true, plain: true, in_sv: false, masked: 'o **** aici' });
  });

  it('allow words clear only their own market (fag = beech in Romanian)', async () => {
    const [r] = await db.sql(
      `select bj.is_profane('fag', 'ro') as ro, bj.is_profane('fag', 'sv') as sv,
              bj.is_profane('futurist', 'ro') as futurist, bj.is_profane('Fittja', 'ro') as fittja`,
    );
    expect(r).toEqual({ ro: false, sv: true, futurist: false, fittja: false });
  });

  it('the Greek market flags Greek terms in capitals, with or without tonos, like content (BJ-435)', async () => {
    const terms = PROFANITY_LISTS.el.terms.map((t) => t.term);
    const sample = terms.filter((t) => /[άέήίόύώ]/u.test(t) && /ς$/u.test(t)).slice(0, 5);
    expect(sample.length).toBeGreaterThan(0);
    const inputs = sample.flatMap((t) => [
      t,
      t.toLocaleUpperCase('el-GR'),
      `Ο ${t}!`,
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/gu, '')
        .normalize('NFC'),
    ]);
    inputs.push('Καλημέρα Αθήνα', 'Βόλος', 'fuck');
    for (const text of inputs) {
      const [r] = await db.sql<{ el: boolean; sv: boolean }>(
        'select bj.is_profane($1, $2) as el, bj.is_profane($1, $3) as sv',
        [text, 'el', 'sv'],
      );
      expect({ text, ...r }).toEqual({
        text,
        el: containsProfanity(text, 'el'),
        sv: containsProfanity(text, 'sv'),
      });
    }
    const [m] = await db.sql<{ masked: string }>('select bj.mask_profanity($1, $2) as masked', [
      `Γεια ${sample[0] as string} εσύ`,
      'el',
    ]);
    expect(m?.masked).toBe('Γεια **** εσύ');
  });
});
