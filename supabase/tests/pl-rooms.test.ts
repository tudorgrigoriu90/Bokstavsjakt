import { randomUUID } from 'node:crypto';
import { defaultCategoryIds, getSeasonalSets } from '@bokstavsjakt/content';
import pl from '../../packages/game-core/src/languages/pl.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-428 · Polish rooms on the server: the Polish library and defaults, Polish profanity, a full
 * round where answers compare with folded diacritics (OQ-95), a daily challenge whose day starts
 * at midnight Europe/Warsaw, and the Polish seasonal sets.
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

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const lib = (id: string): Category => ({ id, name: 'x', custom: false, dict: null });
const plClassics = (n: number) => defaultCategoryIds('pl').slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown>) =>
  db.rpc<Snap>(uid, 'create_room', { settings });
const createError = (uid: string, settings: Record<string, unknown>) =>
  db.rpcError(uid, 'create_room', { settings });

describe('create_room in Polish (BJ-428 AC1)', () => {
  it('defaults to the Polish pool and the eight Polish classic categories', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'pl' });
    expect(s.room.settings.language).toBe('pl');
    expect(s.room.settings.letters).toEqual(pl.defaultPool);
    expect(s.room.settings.categories.map((c) => c.id)).toEqual(defaultCategoryIds('pl'));
    expect(s.room.settings.categories[0]).toEqual({
      id: 'klassiker.panstwo',
      name: 'Państwo',
      custom: false,
      dict: 'land',
    });
  });

  it('takes names and dictionaries from the Polish library', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'pl',
      categories: [{ ...lib('sverige.wojewodztwo'), name: 'Hack', dict: 'nope' }, ...plClassics(2)],
    });
    expect(s.room.settings.categories[0]).toEqual({
      id: 'sverige.wojewodztwo',
      name: 'Województwo',
      custom: false,
      dict: 'wojewodztwo',
    });
  });

  it('rejects Romanian library ids and letters outside the Polish alphabet', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, {
        language: 'pl',
        categories: [...plClassics(3), lib('klassiker.oras')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.id"}' });
    // Ż is not a letter of its own: it folds to Z (OQ-95), so it is not a drawable letter.
    expect(await createError(uid, { language: 'pl', letters: ['A', 'Ż'] })).toMatchObject({
      code: 'invalid_settings',
    });
    // Q, V, X and Y are not in the default pool, but a host may add them.
    const s = await create(uid, { language: 'pl', letters: ['A', 'B', 'V'] });
    expect(s.room.settings.letters).toEqual(['A', 'B', 'V']);
  });

  it('checks custom names with the Polish profanity list', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, { language: 'pl', categories: [...plClassics(3), custom('Kurwa')] }),
    ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
    const s = await create(uid, { language: 'pl', categories: [...plClassics(3), custom('Suka')] });
    expect(s.room.settings.categories[3]).toEqual(custom('Suka'));
  });

  it('a custom name may not reuse a Polish library name (any case)', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, {
        language: 'pl',
        categories: [...plClassics(3), custom('  ZAWÓD ')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.name"}' });
  });
});

describe('a full Polish round (BJ-428 AC1)', () => {
  const T0 = Date.parse('2026-12-14T18:00:00Z');
  const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
  const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

  it('groups answers with folded diacritics, finds dictionary words and masks Polish profanity', async () => {
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('pl', 'land', 'lotwa')
       on conflict do nothing`,
    );
    at(0);
    const host = await db.createUser();
    const s = await create(host, { language: 'pl' });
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
    await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'L']);
    at(3);
    const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
    const roundId = (snap.round as NonNullable<Snap['round']>).id;
    expect(snap.round?.categories[0]?.dict).toBe('land');

    // "Łotwa" starts with Ł, which counts for L (OQ-95); "LOTWA" is the same answer.
    for (const [i, a] of ['Łotwa', 'LOTWA', 'Lis kurwa', 'Niemcy'].entries()) {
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
    expect(byDisplay['Łotwa']).toMatchObject({ knownWord: true, autoInvalid: null });
    expect(byDisplay['Łotwa']?.userIds).toHaveLength(2);
    expect(byDisplay['Niemcy']).toMatchObject({ autoInvalid: 'wrong_letter' });
    expect(byDisplay['Lis ****']).toMatchObject({ knownWord: false, autoInvalid: 'profanity' });
  });
});

describe('the Polish daily challenge (BJ-428 AC1)', () => {
  beforeAll(async () => {
    const rows = await db.sql<{ dict: string }>(
      `select distinct dict from category_library
        where lang = 'pl' and dict is not null and pack_id is null and season_id is null`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const { dict } of rows) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized)
         select 'pl', $1, 'p' || w from unnest(array['xa', 'xb', 'xc', 'xd']) w
         on conflict do nothing`,
        [dict],
      );
    }
  });

  it('starts the Polish day at midnight Europe/Warsaw, an hour after Bucharest', async () => {
    // 22:30 UTC on 10 Nov: 23:30 in Warsaw (still the 10th), 00:30 in Bucharest (the 11th).
    db.clock.set('2026-11-10T22:30:00Z');
    const uid = await db.createUser();
    const day = await db.rpc<{ date: string; letter: string }>(uid, 'get_daily', {
      lang: 'pl',
      start: true,
    });
    expect(day.date).toBe('2026-11-10');
    expect(day.letter).toBe('P');
    db.clock.set('2026-11-10T23:00:00Z');
    expect((await db.rpc<{ date: string }>(uid, 'get_daily', { lang: 'pl' })).date).toBe(
      '2026-11-11',
    );
  });

  it('scores Polish answers with folded diacritics', async () => {
    db.clock.set('2026-11-12T10:00:00Z');
    const uid = await db.createUser();
    const day = await db.rpc<{ date: string }>(uid, 'get_daily', { lang: 'pl', start: true });
    const r = await db.rpc<{ answers: { valid: boolean }[] }>(uid, 'submit_daily', {
      date: day.date,
      answers: ['Pxą', 'bxa'],
      idempotencyKey: randomUUID(),
      lang: 'pl',
    });
    expect(r.answers.map((x) => x.valid)).toEqual([true, false]);
  });
});

describe('Polish seasonal sets (BJ-428 AC2)', () => {
  it('has the four Polish sets with their windows', () => {
    const sets = getSeasonalSets('pl');
    const md = ({ month, day }: { month: number; day: number }) => `${month}/${day}`;
    expect(sets.map((s) => [s.id, md(s.window.from), md(s.window.to)])).toEqual([
      ['pl_wielkanoc', '3/15', '4/27'],
      ['pl_niepodleglosc', '11/4', '11/14'],
      ['pl_andrzejki', '11/22', '11/30'],
      ['pl_wigilia', '12/6', '1/6'],
    ]);
  });
});
