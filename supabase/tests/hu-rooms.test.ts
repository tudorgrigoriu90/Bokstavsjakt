import { randomUUID } from 'node:crypto';
import { defaultCategoryIds, getSeasonalSets, isSeasonActive } from '@bokstavsjakt/content';
import hu from '../../packages/game-core/src/languages/hu.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-440 · Hungarian rooms, daily challenge and seasons on the server: the Hungarian library and
 * defaults, a full round where accents fold (OQ-240), Hungarian profanity, a daily challenge whose
 * day starts at midnight Europe/Budapest next to the Swedish and Romanian ones, and the seasons.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Category {
  id: string | null;
  name: string;
  custom: boolean;
  dict: string | null;
}
interface Snap {
  room: { id: string; settings: { language: string; letters: string[]; categories: Category[] } };
  round: { id: string; categories: Category[] } | null;
}
interface Group {
  display: string;
  userIds: string[];
  knownWord: boolean;
  autoInvalid: 'wrong_letter' | 'profanity' | null;
}
interface DailyResult {
  date: string;
  answers: { text: string; valid: boolean; points: number }[];
  players: number;
}
interface Daily {
  date: string;
  letter: string;
  categories: { id: string | null; name: string; dict: string | null }[];
  played: boolean;
}

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const lib = (id: string): Category => ({ id, name: 'x', custom: false, dict: null });
const huClassics = (n: number) => defaultCategoryIds('hu').slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown>) =>
  db.rpc<Snap>(uid, 'create_room', { settings });
const createError = (uid: string, settings: Record<string, unknown>) =>
  db.rpcError(uid, 'create_room', { settings });

describe('create_room in Hungarian (BJ-440 AC1)', () => {
  it('defaults to the Hungarian pool and the traditional categories', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'hu' });
    expect(s.room.settings.language).toBe('hu');
    expect(s.room.settings.letters).toEqual(hu.defaultPool);
    expect(s.room.settings.categories.map((c) => c.id)).toEqual(defaultCategoryIds('hu'));
    expect(s.room.settings.categories.slice(2, 4)).toEqual([
      { id: 'klassiker.fiu', name: 'Fiú', custom: false, dict: 'pojknamn' },
      { id: 'klassiker.lany', name: 'Lány', custom: false, dict: 'flicknamn' },
    ]);
  });

  it('takes names and dictionaries from the Hungarian library', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'hu',
      categories: [{ ...lib('sverige.varmegye'), name: 'Hack', dict: 'nope' }, ...huClassics(2)],
    });
    expect(s.room.settings.categories[0]).toEqual({
      id: 'sverige.varmegye',
      name: 'Vármegye',
      custom: false,
      dict: 'varmegye',
    });
  });

  it('rejects Swedish and Romanian library ids, and letters outside the alphabet', async () => {
    const uid = await db.createUser();
    for (const id of ['klassiker.stad', 'sverige.judet']) {
      expect(
        await createError(uid, { language: 'hu', categories: [...huClassics(3), lib(id)] }),
      ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.id"}' });
    }
    // Ö, Ü and the other accented letters fold into the base letter (OQ-240).
    expect(await createError(uid, { language: 'hu', letters: ['A', 'Ö'] })).toMatchObject({
      code: 'invalid_settings',
    });
  });

  it('checks custom names with the Hungarian and English lists (kuk is Swedish only)', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'hu',
      categories: [...huClassics(3), custom('Kukorica')],
    });
    expect(s.room.settings.categories[3]).toEqual(custom('Kukorica'));
    expect(
      await createError(uid, { language: 'hu', categories: [...huClassics(3), custom('Kurva')] }),
    ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
    expect(
      await createError(uid, {
        language: 'sv',
        categories: [
          ...['stad', 'land', 'djur'].map((c) => lib(`klassiker.${c}`)),
          custom('Kukorica'),
        ],
      }),
    ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
  });

  it('a custom name may not reuse a Hungarian library name (any case)', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, {
        language: 'hu',
        categories: [...huClassics(3), custom(' VÁRMEGYE ')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.name"}' });
  });
});

describe('a full Hungarian round (BJ-440 AC1)', () => {
  const T0 = Date.parse('2026-12-09T18:00:00Z');
  const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
  const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

  it('groups answers without accents, finds dictionary words and masks Hungarian profanity', async () => {
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('hu', 'stad', 'bekescsaba')
       on conflict do nothing`,
    );
    at(0);
    const host = await db.createUser();
    const s = await create(host, {
      language: 'hu',
      categories: ['klassiker.varos', 'klassiker.orszag', 'klassiker.allat'].map(lib),
    });
    const roomId = s.room.id;
    const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
      roomId,
    ])) as [{ code: string }];
    const players = [host];
    for (let i = 1; i < 4; i++) {
      const g = await db.createUser();
      await db.rpc(g, 'join_room', { code });
      players.push(g);
    }
    await db.rpc(host, 'start_game', { roomId });
    await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
    at(3);
    const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
    const roundId = (snap.round as NonNullable<Snap['round']>).id;
    expect(snap.round?.categories[0]).toMatchObject({ name: 'Város', dict: 'stad' });

    for (const [i, a] of ['Békéscsaba', 'BEKESCSABA', 'Barom', 'Szeged'].entries()) {
      at(10 + i);
      await db.rpc(players[i] as string, 'submit_answers', {
        roomId,
        roundId,
        answers: [a],
        idempotencyKey: randomUUID(),
      });
    }
    for (const t of [93, 96]) {
      at(t);
      await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [
        roomId,
        iso(t),
      ]);
      await db.rpc(host, 'advance_room', { roomId });
    }
    const review = await db.rpc<{ groups: Group[] }>(host, 'get_review', {
      roomId,
      roundId,
      categoryIndex: 0,
    });
    const byDisplay = Object.fromEntries(review.groups.map((g) => [g.display, g]));
    expect(review.groups).toHaveLength(3);
    expect(byDisplay['Békéscsaba']).toMatchObject({ knownWord: true, autoInvalid: null });
    expect(byDisplay['Békéscsaba']?.userIds).toHaveLength(2);
    expect(byDisplay['****']).toMatchObject({ knownWord: false, autoInvalid: 'profanity' });
    expect(byDisplay['Szeged']).toMatchObject({ autoInvalid: 'wrong_letter' });
  });

  it('chat in a Hungarian room masks Hungarian terms, with or without accents', async () => {
    const [r] = await db.sql(
      `select bj.mask_profanity('egy kukorica és egy kurva', 'hu') as hu,
              bj.mask_profanity('csöcs', 'hu') as accent, bj.mask_profanity('csocs', 'hu') as bare`,
    );
    expect(r).toEqual({ hu: 'egy kukorica és egy ****', accent: '****', bare: '****' });
  });
});

describe('the Hungarian daily challenge (BJ-440 AC1)', () => {
  /** Each country's dictionaries only have words on its own letter: the letters must differ. */
  beforeAll(async () => {
    for (const [lang, letter] of [
      ['sv', 'b'],
      ['ro', 'c'],
      ['hu', 'g'],
    ] as const) {
      const rows = await db.sql<{ dict: string }>(
        `select distinct dict from category_library
          where lang = $1 and dict is not null and pack_id is null and season_id is null`,
        [lang],
      );
      expect(rows.length).toBeGreaterThanOrEqual(8);
      for (const { dict } of rows) {
        await db.sql(
          `insert into dictionary_entries (lang, dict, normalized)
           select $1, $2, $3 || w from unnest(array['xa', 'xb', 'xc', 'xd']) w
           on conflict do nothing`,
          [lang, dict, letter],
        );
      }
    }
  });
  const getDaily = (uid: string, lang?: string) =>
    db.rpc<Daily>(uid, 'get_daily', lang ? { lang, start: true } : { start: true });

  it('gives Hungary its own challenge from its library and pool', async () => {
    db.clock.set('2026-11-10T09:00:00Z');
    const uid = await db.createUser();
    const huDaily = await getDaily(uid, 'hu');
    expect(huDaily.letter).toBe('G');
    expect((await getDaily(uid, 'sv')).letter).toBe('B');
    expect((await getDaily(uid, 'ro')).letter).toBe('C');
    const huIds = (
      await db.sql<{ id: string }>(`select id from category_library where lang = 'hu'`)
    ).map((r) => r.id);
    for (const c of huDaily.categories) expect(huIds).toContain(c.id);
  });

  it('starts the Hungarian day at midnight Europe/Budapest, with Stockholm, an hour after Bucharest', async () => {
    const uid = await db.createUser();
    db.clock.set('2026-11-10T22:30:00Z');
    expect((await getDaily(uid, 'hu')).date).toBe('2026-11-10');
    expect((await getDaily(uid, 'sv')).date).toBe('2026-11-10');
    expect((await getDaily(uid, 'ro')).date).toBe('2026-11-11');
    db.clock.set('2026-11-10T23:00:00Z');
    expect((await getDaily(uid, 'hu')).date).toBe('2026-11-11');
    // Summer time: midnight is 22:00 UTC.
    db.clock.set('2026-07-10T22:00:00Z');
    expect((await getDaily(uid, 'hu')).date).toBe('2026-07-11');
  });

  it('scores Hungarian answers without accents and keeps the countries apart', async () => {
    db.clock.set('2026-11-12T10:00:00Z');
    const uid = await db.createUser();
    const day = await getDaily(uid, 'hu');
    const r = await db.rpc<DailyResult>(uid, 'submit_daily', {
      date: day.date,
      answers: ['Gxá', 'GXB', 'cxa'],
      idempotencyKey: randomUUID(),
      lang: 'hu',
    });
    expect(r.answers.map((x) => x.valid)).toEqual([true, true, false]);
    expect(r.players).toBe(1);
    expect((await getDaily(uid, 'sv')).played).toBe(false);
    expect((await getDaily(uid, 'ro')).played).toBe(false);
  });

  it('the hourly job prepares Hungary too', async () => {
    db.clock.set('2026-11-25T10:00:00Z');
    await db.sql('select bj.daily_job()');
    const rows = await db.sql<{ lang: string }>(
      `select lang from daily_challenges where date = '2026-11-26' order by lang`,
    );
    expect(rows.map((r) => r.lang)).toEqual(['hu', 'ro', 'sv']);
  });
});

describe('Hungarian seasons (BJ-440 AC2)', () => {
  const active = async (set: string, at: string) =>
    (await db.sql<{ a: boolean }>('select bj.season_active($1, $2) as a', [set, at]))[0]?.a;

  it('follow the Budapest calendar like the content rule', async () => {
    const cases: [string, string, boolean][] = [
      ['hu_husvet', '2026-03-19T22:59:59Z', false],
      ['hu_husvet', '2026-03-19T23:00:00Z', true],
      ['hu_husvet', '2026-04-27T21:59:59Z', true],
      ['hu_husvet', '2026-04-27T22:00:00Z', false],
      ['hu_augusztus20', '2026-08-20T12:00:00Z', true],
      ['hu_karacsony', '2027-01-06T22:59:59Z', true],
      ['hu_karacsony', '2027-01-06T23:00:00Z', false],
    ];
    for (const [id, at, expected] of cases) {
      const set = getSeasonalSets('hu').find((s) => s.id === id);
      expect(isSeasonActive(set as NonNullable<typeof set>, new Date(at))).toBe(expected);
      expect([id, at, await active(id, at)]).toEqual([id, at, expected]);
    }
  });

  it('a Hungarian room may use a Hungarian seasonal category in season only (free host)', async () => {
    const base = huClassics(3);
    const cat = getSeasonalSets('hu').find((s) => s.id === 'hu_karacsony')?.categories[0];
    const id = cat?.id as string;
    const uid = await db.createUser();
    db.clock.set('2026-12-20T12:00:00Z');
    const s = await create(uid, { language: 'hu', categories: [...base, lib(id)] });
    expect(s.room.settings.categories[3]?.name).toBe(cat?.name.hu);
    db.clock.set('2026-08-01T12:00:00Z');
    expect(
      await createError(uid, { language: 'hu', categories: [...base, lib(id)] }),
    ).toMatchObject({ code: 'pro_required', detail: '{"field": "categories.3"}' });
  });

  it('Hungary has no paid pack categories (OQ-70)', async () => {
    expect(
      await db.sql(`select id from category_library where lang = 'hu' and pack_id is not null`),
    ).toEqual([]);
  });
});
