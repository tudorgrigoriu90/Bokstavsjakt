import { randomUUID } from 'node:crypto';
import {
  CONTENT_LANGS,
  defaultCategoryIds,
  getCategoryLibrary,
  labelIn,
} from '@bokstavsjakt/content';
import ro from '../../packages/game-core/src/languages/ro.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-356 · Romanian rooms on the server: the Romanian library, defaults, room-language profanity
 * and a full round where answers compare without diacritics (OQ-69).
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
const roClassics = (n: number) => defaultCategoryIds('ro').slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown>) =>
  db.rpc<Snap>(uid, 'create_room', { settings });
const createError = (uid: string, settings: Record<string, unknown>) =>
  db.rpcError(uid, 'create_room', { settings });

describe('Romanian category library (BJ-356 AC1)', () => {
  // Every country with content (BJ-425): a new country's library migration is checked here too.
  it.each(CONTENT_LANGS)('category_library equals packages/content for %s', async (lang) => {
    const rows = await db.sql<{ id: string; name: string; dict: string | null }>(
      `select id, name, dict from category_library
        where lang = $1 and pack_id is null and season_id is null order by id collate "C"`,
      [lang],
    );
    const expected = getCategoryLibrary(lang)
      .map((c) => ({ id: c.id, name: labelIn(c.name, lang), dict: c.dict }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(rows).toEqual(expected);
  });
});

describe('create_room in Romanian (BJ-356 AC1)', () => {
  it('defaults to the Romanian pool and Romanian classic categories', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'ro' });
    expect(s.room.settings.language).toBe('ro');
    expect(s.room.settings.letters).toEqual(ro.defaultPool);
    expect(s.room.settings.categories.map((c) => c.id)).toEqual(defaultCategoryIds('ro'));
    expect(s.room.settings.categories[0]).toEqual({
      id: 'klassiker.oras',
      name: 'Oraș',
      custom: false,
      dict: 'stad',
    });
  });

  it('takes names and dictionaries from the Romanian library', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'ro',
      categories: [{ ...lib('sverige.judet'), name: 'Hack', dict: 'nope' }, ...roClassics(2)],
    });
    expect(s.room.settings.categories[0]).toEqual({
      id: 'sverige.judet',
      name: 'Județ',
      custom: false,
      dict: 'judet',
    });
  });

  it('rejects Swedish library ids in a Romanian room and vice versa', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, {
        language: 'ro',
        categories: [...roClassics(3), lib('klassiker.stad')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.id"}' });
    expect(
      await createError(uid, { language: 'sv', categories: [lib('klassiker.oras')] }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.0.id"}' });
  });

  it('rejects Swedish letters in a Romanian room', async () => {
    const uid = await db.createUser();
    expect(await createError(uid, { language: 'ro', letters: ['A', 'Å'] })).toMatchObject({
      code: 'invalid_settings',
    });
  });

  it('checks custom names with the room language list (fag = beech in Romanian)', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'ro', categories: [...roClassics(3), custom('Fag')] });
    expect(s.room.settings.categories[3]).toEqual(custom('Fag'));
    expect(
      await createError(uid, { language: 'ro', categories: [...roClassics(3), custom('Pulă')] }),
    ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
    expect(
      await createError(uid, {
        language: 'sv',
        categories: [...['stad', 'land', 'djur'].map((c) => lib(`klassiker.${c}`)), custom('Fag')],
      }),
    ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
  });

  it('a custom name may not reuse a Romanian library name (any case, like game-core)', async () => {
    const uid = await db.createUser();
    expect(
      await createError(uid, {
        language: 'ro',
        categories: [...roClassics(3), custom('  JUDEȚ ')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.name"}' });
  });
});

describe('a full Romanian round (BJ-356 AC2)', () => {
  const T0 = Date.parse('2026-12-09T18:00:00Z');
  const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
  const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

  it('groups answers without diacritics, finds dictionary words and masks Romanian profanity', async () => {
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('ro', 'stad', 'brasov')
       on conflict do nothing`,
    );
    at(0);
    const host = await db.createUser();
    const s = await create(host, { language: 'ro' });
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
    expect(snap.round?.categories[0]?.dict).toBe('stad');

    for (const [i, a] of ['Brașov', 'BRASOV', 'Bozgorii', 'Sibiu'].entries()) {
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
    expect(byDisplay['Brașov']).toMatchObject({ knownWord: true, autoInvalid: null });
    expect(byDisplay['Brașov']?.userIds).toHaveLength(2);
    expect(byDisplay['****']).toMatchObject({ knownWord: false, autoInvalid: 'profanity' });
    expect(byDisplay['Sibiu']).toMatchObject({ autoInvalid: 'wrong_letter' });
  });

  it('chat in a Romanian room masks Romanian terms but keeps fag', async () => {
    const [r] = await db.sql(
      `select bj.mask_profanity('un fag și o pizdă', 'ro') as ro, bj.mask_profanity('un fag', 'sv') as sv`,
    );
    expect(r).toEqual({ ro: 'un fag și o ****', sv: 'un ****' });
  });
});
