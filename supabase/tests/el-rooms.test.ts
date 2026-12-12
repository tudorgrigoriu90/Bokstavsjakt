import { randomUUID } from 'node:crypto';
import { defaultCategoryIds, getCategoryLibrary, labelIn } from '@bokstavsjakt/content';
import el from '../../packages/game-core/src/languages/el.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-436 · Greek rooms on the server: the Greek library and defaults, Greek letters only, custom
 * names checked by the Greek profanity list, a full round where answers compare without tonos and
 * final ς and with the article skipped, and a daily challenge whose day starts at midnight in
 * Athens.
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
  round: { id: string; letter: string; categories: Category[] } | null;
}
interface Group {
  display: string;
  userIds: string[];
  knownWord: boolean;
  autoInvalid: 'wrong_letter' | 'profanity' | null;
}
interface Daily {
  date: string;
  letter: string;
  categories: { id: string | null; name: string; dict: string | null }[];
}

const custom = (name: string): Category => ({ id: null, name, custom: true, dict: null });
const lib = (id: string): Category => ({ id, name: 'x', custom: false, dict: null });
const elClassics = (n: number) => defaultCategoryIds('el').slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown>) =>
  db.rpc<Snap>(uid, 'create_room', { settings });
const createError = (uid: string, settings: Record<string, unknown>) =>
  db.rpcError(uid, 'create_room', { settings });

describe('create_room in Greek (BJ-436)', () => {
  it('defaults to the Greek pool and the eight Greek columns, Φαγητό last', async () => {
    const uid = await db.createUser();
    const s = await create(uid, { language: 'el' });
    expect(s.room.settings.language).toBe('el');
    expect(s.room.settings.letters).toEqual(el.defaultPool);
    expect(s.room.settings.letters).not.toContain('Ξ');
    expect(s.room.settings.categories.map((c) => c.id)).toEqual(defaultCategoryIds('el'));
    expect(s.room.settings.categories[0]).toEqual({
      id: 'klassiker.onoma',
      name: 'Όνομα',
      custom: false,
      dict: 'fornamn',
    });
    expect(s.room.settings.categories[7]).toEqual({
      id: 'klassiker.fagito',
      name: 'Φαγητό',
      custom: false,
      dict: 'fagito',
    });
  });

  it('takes the Greek library rows and accepts any of the 24 letters, but no Latin one', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'el',
      letters: ['Ξ', 'Ψ', 'Ω'],
      categories: [{ ...lib('sverige.nomos'), name: 'Hack', dict: 'nope' }, ...elClassics(2)],
    });
    expect(s.room.settings.letters).toEqual(['Ξ', 'Ψ', 'Ω']);
    expect(s.room.settings.categories[0]).toEqual({
      id: 'sverige.nomos',
      name: 'Νομός',
      custom: false,
      dict: 'nomos',
    });
    // A Latin A looks like the Greek Α but is another letter (OQ-230).
    expect(await createError(uid, { language: 'el', letters: ['Α', 'A'] })).toMatchObject({
      code: 'invalid_settings',
    });
    expect(
      await createError(uid, {
        language: 'el',
        categories: [...elClassics(3), lib('klassiker.stad')],
      }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.id"}' });
  });

  it('checks custom names with the Greek list, with or without tonos and in capitals', async () => {
    const uid = await db.createUser();
    const [{ term }] = (await db.sql<{ term: string }>(
      `select term from profanity_terms where lang = 'el' and term ~ '[άέήίόύώ]' and term ~ 'ς$'
        order by term collate "C" limit 1`,
    )) as [{ term: string }];
    for (const name of [term, term.toLocaleUpperCase('el-GR')]) {
      expect(
        await createError(uid, { language: 'el', categories: [...elClassics(3), custom(name)] }),
      ).toMatchObject({ code: 'profanity', detail: '{"field": "categories.3.name"}' });
    }
    const ok = await create(uid, {
      language: 'el',
      categories: [...elClassics(3), custom('Νησί του Αιγαίου')],
    });
    expect(ok.room.settings.categories[3]).toEqual(custom('Νησί του Αιγαίου'));
    // A custom name may not repeat a library name, written without tonos either.
    expect(
      await createError(uid, { language: 'el', categories: [...elClassics(3), custom(' ΖΩΟ ')] }),
    ).toMatchObject({ code: 'invalid_settings', detail: '{"field": "categories.3.name"}' });
  });
});

describe('a full Greek round (BJ-436)', () => {
  const T0 = Date.parse('2026-12-13T18:00:00Z');
  const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
  const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

  it('groups answers without tonos, final ς or article and finds dictionary words', async () => {
    at(0);
    const host = await db.createUser();
    const s = await create(host, {
      language: 'el',
      categories: [lib('klassiker.poli'), ...elClassics(2)],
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
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('el', 'stad', 'βολοσ')
       on conflict do nothing`,
    );
    await db.rpc(host, 'start_game', { roomId });
    await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'Β']);
    at(3);
    const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
    const roundId = (snap.round as NonNullable<Snap['round']>).id;
    expect(snap.round?.categories[0]?.dict).toBe('stad');

    // "ο Βόλος" and "ΒΟΛΟΣ" are one known answer, "Βέροια" another; "Πάτρα" is the wrong letter.
    for (const [i, a] of ['ο Βόλος', 'ΒΟΛΟΣ', 'Βέροια', 'Πάτρα'].entries()) {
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
    const byUsers = review.groups.map((g) => ({
      size: g.userIds.length,
      knownWord: g.knownWord,
      autoInvalid: g.autoInvalid,
    }));
    expect(review.groups).toHaveLength(3);
    expect(byUsers).toContainEqual({ size: 2, knownWord: true, autoInvalid: null });
    expect(review.groups.find((g) => g.userIds.includes(players[3] as string))).toMatchObject({
      autoInvalid: 'wrong_letter',
    });
  });
});

describe('the Greek library and daily challenge (BJ-436)', () => {
  it('category_library equals packages/content for Greece', async () => {
    const rows = await db.sql<{ id: string; name: string; dict: string | null }>(
      `select id, name, dict from category_library
        where lang = 'el' and pack_id is null and season_id is null order by id collate "C"`,
    );
    const expected = getCategoryLibrary('el')
      .map((c) => ({ id: c.id, name: labelIn(c.name, 'el'), dict: c.dict }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(rows).toEqual(expected);
    expect(rows.length).toBeGreaterThanOrEqual(60);
  });

  it('starts the Greek day at midnight Europe/Athens, from the Greek library and pool', async () => {
    const rows = await db.sql<{ dict: string }>(
      `select distinct dict from category_library
        where lang = 'el' and dict is not null and pack_id is null and season_id is null`,
    );
    for (const { dict } of rows) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized)
         select 'el', $1, 'κ' || w from unnest(array['α', 'β', 'γ', 'δ']) w
         on conflict do nothing`,
        [dict],
      );
    }
    // Athens is UTC+2 in December: 21:30 UTC is still 10 Dec there, 22:30 UTC is 11 Dec (in
    // Stockholm both are 10 Dec).
    const uid = await db.createUser();
    db.clock.set('2026-12-10T21:30:00Z');
    expect((await db.rpc<Daily>(uid, 'get_daily', { lang: 'el' })).date).toBe('2026-12-10');
    db.clock.set('2026-12-10T22:30:00Z');
    const gr = await db.rpc<Daily>(uid, 'get_daily', { lang: 'el', start: true });
    expect(gr.date).toBe('2026-12-11');
    // Only Κ has words in every dictionary here, so the challenge draws Κ from the Greek pool.
    expect(gr.letter).toBe('Κ');
    expect(el.defaultPool).toContain(gr.letter);
    const ids = getCategoryLibrary('el').map((c) => c.id);
    for (const c of gr.categories) expect(ids).toContain(c.id);
    // "Κά" folds to "κα", a word of every dictionary here; a Latin "Ka" is not Greek.
    const answers = gr.categories.map((_, i) => (i === 0 ? 'Ka' : 'Κά'));
    const result = await db.rpc<{ answers: { valid: boolean }[] }>(uid, 'submit_daily', {
      date: gr.date,
      answers,
      idempotencyKey: randomUUID(),
      lang: 'el',
    });
    expect(result.answers.map((a) => a.valid)).toEqual(answers.map((_, i) => i !== 0));
  });
});
