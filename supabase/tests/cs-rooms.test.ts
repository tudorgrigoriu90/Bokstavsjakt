import { randomUUID } from 'node:crypto';
import { defaultCategoryIds } from '@bokstavsjakt/content';
import cs from '../../packages/game-core/src/languages/cs.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-432 · Czech rooms on the server: the Czech defaults and pool, Czech library ids only,
 * Czech profanity in custom names, a full round where answers compare without háčky and čárky
 * (OQ-220), and the Czech daily challenge starting at midnight Europe/Prague.
 * (Library and season parity with packages/content: romanian-rooms and seasons tests, per country.)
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
const csClassics = (n: number) => defaultCategoryIds('cs').slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown>) =>
  db.rpc<Snap>(uid, 'create_room', { settings });
const createError = (uid: string, settings: Record<string, unknown>) =>
  db.rpcError(uid, 'create_room', { settings });

describe('create_room in Czech (BJ-432)', () => {
  it('defaults to the Czech pool of 22 letters and the 8 Czech classic categories', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'cs' });
    expect(s.room.settings.language).toBe('cs');
    expect(s.room.settings.letters).toEqual(cs.defaultPool);
    expect(s.room.settings.categories.map((c) => c.id)).toEqual([
      'klassiker.jmeno',
      'klassiker.zvire',
      'klassiker.mesto',
      'klassiker.vec',
      'klassiker.zeme',
      'klassiker.rostlina',
      'klassiker.povolani',
      'klassiker.reka',
    ]);
    expect(s.room.settings.categories[2]).toEqual({
      id: 'klassiker.mesto',
      name: 'Město',
      custom: false,
      dict: 'stad',
    });
  });

  it('takes names and dictionaries from the Czech library', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'cs',
      categories: [{ ...lib('sverige.kraj'), name: 'Hack', dict: 'nope' }, ...csClassics(2)],
    });
    expect(s.room.settings.categories[0]).toEqual({
      id: 'sverige.kraj',
      name: 'Kraj',
      custom: false,
      dict: 'kraj',
    });
  });

  it('rejects Swedish and Romanian library ids and letters outside the alphabet', async () => {
    const uid = await db.createUser();
    for (const id of ['klassiker.stad', 'klassiker.oras']) {
      expect(
        await createError(uid, { language: 'cs', categories: [...csClassics(3), lib(id)] }),
      ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.id"}' });
    }
    for (const letters of [
      ['A', 'Č'],
      ['A', 'Å'],
    ]) {
      expect(await createError(uid, { language: 'cs', letters })).toMatchObject({
        code: 'invalid_settings',
      });
    }
  });

  it('accepts Q, W, X and Y when the host adds them', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'cs', letters: ['A', 'Q', 'W', 'X', 'Y'] });
    expect(s.room.settings.letters).toEqual(['A', 'Q', 'W', 'X', 'Y']);
  });

  it('checks custom names with the Czech list and English, whole words only', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'cs',
      categories: [...csClassics(3), custom('Soustava')],
    });
    expect(s.room.settings.categories[3]).toEqual(custom('Soustava'));
    for (const name of ['Kurva', 'Fuck']) {
      expect(
        await createError(uid, { language: 'cs', categories: [...csClassics(3), custom(name)] }),
      ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
    }
  });
});

describe('a full Czech round (BJ-432)', () => {
  const T0 = Date.parse('2026-12-09T18:00:00Z');
  const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
  const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

  it('groups answers without diacritics, finds dictionary words and masks Czech profanity', async () => {
    at(0);
    const host = await db.createUser();
    const s = await create(host, { language: 'cs' });
    const roomId = s.room.id;
    const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
      roomId,
    ])) as [{ code: string }];
    const players = [host];
    for (let i = 1; i < 5; i++) {
      const g = await db.createUser();
      await db.rpc(g, 'join_room', { code });
      players.push(g);
    }
    await db.rpc(host, 'start_game', { roomId });
    await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'C']);
    at(3);
    const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
    const roundId = (snap.round as NonNullable<Snap['round']>).id;
    // Jméno (first names): Čeněk is a Czech given name only typed with or without diacritics.
    expect(snap.round?.categories[0]?.dict).toBe('fornamn');
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('cs', 'fornamn', 'cenek')
       on conflict do nothing`,
    );

    for (const [i, a] of ['Čeněk', 'CENEK', 'Ctibor', 'Čurák', 'Bohumil'].entries()) {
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
    expect(review.groups).toHaveLength(4);
    expect(byDisplay['Čeněk']).toMatchObject({ knownWord: true, autoInvalid: null });
    expect(byDisplay['Čeněk']?.userIds).toHaveLength(2);
    expect(byDisplay['Ctibor']).toMatchObject({ autoInvalid: null });
    expect(byDisplay['****']).toMatchObject({ autoInvalid: 'profanity' });
    expect(byDisplay['Bohumil']).toMatchObject({ autoInvalid: 'wrong_letter' });
  });

  it('chat in a Czech room masks Czech terms but not words that only fold like them', async () => {
    const [r] = await db.sql(`select bj.mask_profanity('ta soustava je kurva dobrá', 'cs') as cs`);
    expect(r).toEqual({ cs: 'ta soustava je **** dobrá' });
  });
});

describe('the Czech daily challenge (BJ-432)', () => {
  beforeAll(async () => {
    const rows = await db.sql<{ dict: string }>(
      `select distinct dict from category_library
        where lang = 'cs' and dict is not null and pack_id is null and season_id is null`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const { dict } of rows) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized)
         select 'cs', $1, 'd' || w from unnest(array['xa', 'xb', 'xc', 'xd']) w
         on conflict do nothing`,
        [dict],
      );
    }
  });

  it('starts at midnight Europe/Prague and takes categories from the Czech library', async () => {
    // 23:30 UTC on 10 Dec: already 11 Dec in Prague (UTC+1), still 10 Dec in UTC.
    db.clock.set('2026-12-10T22:30:00Z');
    const uid = await db.createUser();
    const before = await db.rpc<{ date: string }>(uid, 'get_daily', { lang: 'cs' });
    expect(before.date).toBe('2026-12-10');
    db.clock.set('2026-12-10T23:00:00Z');
    const daily = await db.rpc<{
      date: string;
      letter: string;
      categories: { id: string | null }[];
    }>(uid, 'get_daily', { lang: 'cs', start: true });
    expect(daily.date).toBe('2026-12-11');
    expect(daily.letter).toBe('D');
    const ids = (
      await db.sql<{ id: string }>(`select id from category_library where lang = 'cs'`)
    ).map((r) => r.id);
    for (const c of daily.categories) expect(ids).toContain(c.id);
    const result = await db.rpc<{ answers: { valid: boolean }[] }>(uid, 'submit_daily', {
      date: daily.date,
      answers: ['Dxá', 'Dxb'],
      idempotencyKey: randomUUID(),
      lang: 'cs',
    });
    expect(result.answers.map((a) => a.valid)).toEqual([true, true]);
  });

  it('the hourly job prepares the Czech day', async () => {
    db.clock.set('2026-12-12T10:00:00Z');
    await db.sql('select bj.daily_job()');
    const rows = await db.sql<{ date: string }>(
      `select to_char(date, 'YYYY-MM-DD') as date from daily_challenges
        where lang = 'cs' and date >= '2026-12-12' order by date`,
    );
    expect(rows).toEqual([{ date: '2026-12-12' }, { date: '2026-12-13' }]);
  });
});
