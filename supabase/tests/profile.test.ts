import { randomUUID } from 'node:crypto';
import { AVATAR_IDS, QUICK_PHRASES, REACTION_EMOJI } from '@bokstavsjakt/content';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

/** An anonymous auth user without a profile row (as right after signInAnonymously). */
async function anonymousUser(): Promise<string> {
  const id = randomUUID();
  await db.sql('insert into auth.users (id) values ($1)', [id]);
  return id;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('ensure_profile (BJ-130)', () => {
  it('creates exactly one profile row with defaults and returns the Profile shape', async () => {
    const uid = await anonymousUser();
    const profile = await db.rpc(uid, 'ensure_profile', {});
    expect(profile).toEqual({
      userId: uid,
      nickname: 'Spelare',
      avatar: 'av01',
      ageConfirmed: false,
      showProBadge: true,
      settings: {},
      createdAt: expect.stringMatching(ISO),
    });
    const rows = await db.sql('select id from profiles where id = $1', [uid]);
    expect(rows).toHaveLength(1);
  });

  it('is idempotent: a second call returns the same row and changes nothing', async () => {
    const uid = await anonymousUser();
    const first = await db.rpc(uid, 'ensure_profile', {});
    await db.sql(`update profiles set nickname = 'Alva' where id = $1`, [uid]);
    const second = await db.rpc(uid, 'ensure_profile', {});
    expect(second).toEqual({ ...first, nickname: 'Alva' });
    expect(await db.sql('select id from profiles where id = $1', [uid])).toHaveLength(1);
  });

  it('rejects unknown payload keys and callers without a JWT', async () => {
    const uid = await anonymousUser();
    expect(await failure(db, uid, 'ensure_profile', { nickname: 'x' })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'nickname' },
    });
    await expect(db.admin((q) => q(`select public.ensure_profile('{}'::jsonb)`))).rejects.toThrow(
      'not_authenticated',
    );
  });

  it('is not executable by anon', async () => {
    await expect(db.asAnon((q) => q(`select public.ensure_profile('{}'::jsonb)`))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('stores no e-mail, phone or other identifier (NFR-PRIV-1)', async () => {
    const cols = await db.sql<{ c: string }>(
      `select column_name as c from information_schema.columns
        where table_schema = 'public' and table_name = 'profiles' order by ordinal_position`,
    );
    const names = cols.map((r) => r.c);
    for (const forbidden of ['email', 'phone', 'ip', 'device_id', 'name', 'birthdate']) {
      expect(names).not.toContain(forbidden);
    }
  });
});

describe('content ids the server validates (parity with packages/content)', () => {
  it.each([
    ['avatars', [...AVATAR_IDS]],
    ['quick_phrases', QUICK_PHRASES.map((q) => q.id)],
    ['reaction_emoji', [...REACTION_EMOJI]],
  ])('app_config.%s', async (key, ids) => {
    const [row] = await db.sql<{ v: unknown }>('select value as v from app_config where key = $1', [
      key,
    ]);
    expect(row?.v).toEqual(ids);
  });
});

describe('update_profile (BJ-131)', () => {
  const update = (uid: string, p: object) => db.rpc(uid, 'update_profile', p);

  it('updates every field of the caller and returns the Profile', async () => {
    const uid = await anonymousUser();
    const profile = await update(uid, {
      nickname: '  Alva   Ek ',
      avatar: 'av12',
      ageConfirmed: true,
      showProBadge: false,
      settings: { uiLanguage: 'en', sound: false, reminderTime: '18:00' },
    });
    expect(profile).toEqual({
      userId: uid,
      nickname: 'Alva Ek',
      avatar: 'av12',
      ageConfirmed: true,
      showProBadge: false,
      settings: { uiLanguage: 'en', sound: false, reminderTime: '18:00' },
      createdAt: expect.stringMatching(ISO),
    });
    expect(await db.rpc(uid, 'ensure_profile', {})).toEqual(profile);
  });

  it('accepts Romanian as the UI language (BJ-351)', async () => {
    const uid = await anonymousUser();
    const p = await update(uid, { settings: { uiLanguage: 'ro' } });
    expect(p).toMatchObject({ settings: { uiLanguage: 'ro' } });
  });

  it('stores the game country and the friends leaderboard opt-in (protocol 6, BJ-354)', async () => {
    const uid = await anonymousUser();
    const p = await update(uid, { settings: { gameLanguage: 'ro', friendsLeaderboard: true } });
    expect(p).toMatchObject({ settings: { gameLanguage: 'ro', friendsLeaderboard: true } });
    await expect(update(uid, { settings: { gameLanguage: 'en' } })).rejects.toMatchObject({
      message: 'invalid_payload',
    });
    await expect(update(uid, { settings: { friendsLeaderboard: 'yes' } })).rejects.toMatchObject({
      message: 'invalid_payload',
    });
  });

  it('leaves absent keys unchanged, merges settings and removes keys set to null', async () => {
    const uid = await anonymousUser();
    await update(uid, {
      nickname: 'Bosse',
      settings: { sound: true, music: true, uiLanguage: 'sv' },
    });
    const p = await update(uid, { settings: { music: null, haptics: false, chatDefault: 'off' } });
    expect(p).toMatchObject({
      nickname: 'Bosse',
      avatar: 'av01',
      settings: { sound: true, uiLanguage: 'sv', haptics: false, chatDefault: 'off' },
    });
    expect(await update(uid, { settings: null })).toEqual(p);
    expect(await update(uid, {})).toEqual(p);
  });

  it('accepts 2 and 16 characters (code points, Å/Ä/Ö kept as typed)', async () => {
    const uid = await anonymousUser();
    expect(await update(uid, { nickname: 'Öv' })).toMatchObject({ nickname: 'Öv' });
    expect(await update(uid, { nickname: 'Åsa Älvdalen 123' })).toMatchObject({
      nickname: 'Åsa Älvdalen 123',
    });
  });

  it.each([
    ['too short', 'A'],
    ['too short after trimming', '  B  '],
    ['too long', 'Abcdefghijklmnopq'],
    ['empty', ''],
    ['control character', 'Al\u0007va'],
    ['zero-width character', 'Al​va'],
  ])('%s → invalid_nickname', async (_name, nickname) => {
    const uid = await anonymousUser();
    expect(await failure(db, uid, 'update_profile', { nickname })).toEqual({
      code: 'invalid_nickname',
      detail: { field: 'nickname' },
    });
  });

  it.each(['fitta', 'B1tch', 'f u c k'])('profane nickname %s → profanity', async (nickname) => {
    const uid = await anonymousUser();
    expect(await failure(db, uid, 'update_profile', { nickname })).toEqual({
      code: 'profanity',
      detail: { field: 'nickname' },
    });
  });

  it('allows Swedish places on the allow-list', async () => {
    const uid = await anonymousUser();
    expect(await update(uid, { nickname: 'Fittja' })).toMatchObject({ nickname: 'Fittja' });
  });

  it.each(['av29', 'a01', 'AV01', ''])('avatar %p → invalid_avatar', async (avatar) => {
    const uid = await anonymousUser();
    expect(await failure(db, uid, 'update_profile', { avatar })).toEqual({
      code: 'invalid_avatar',
      detail: { field: 'avatar' },
    });
  });

  it('nothing is written when any field is invalid', async () => {
    const uid = await anonymousUser();
    await update(uid, { nickname: 'Cilla' });
    await failure(db, uid, 'update_profile', { nickname: 'Doris', avatar: 'zz' });
    expect(await db.rpc(uid, 'ensure_profile', {})).toMatchObject({ nickname: 'Cilla' });
  });

  it.each([
    [{ age: true }, { unknownKey: 'age' }],
    [{ nickname: 5 }, { badType: 'nickname' }],
    [{ ageConfirmed: 'yes' }, { badType: 'ageConfirmed' }],
    [{ showProBadge: 1 }, { badType: 'showProBadge' }],
    [{ avatar: ['av01'] }, { badType: 'avatar' }],
    [{ settings: [] }, { badType: 'settings' }],
    [{ settings: { volume: 3 } }, { unknownKey: 'settings.volume' }],
    [{ settings: { uiLanguage: 'de' } }, { badType: 'settings.uiLanguage' }],
    [{ settings: { theme: 'dark' } }, { unknownKey: 'settings.theme' }],
    [{ settings: { chatDefault: 'loud' } }, { badType: 'settings.chatDefault' }],
    [{ settings: { reminderTime: '24:00' } }, { badType: 'settings.reminderTime' }],
    [{ settings: { reminderTime: 1800 } }, { badType: 'settings.reminderTime' }],
    [{ settings: { sound: 'on' } }, { badType: 'settings.sound' }],
  ])('%j → invalid_payload %j', async (p, detail) => {
    const uid = await anonymousUser();
    expect(await failure(db, uid, 'update_profile', p)).toEqual({
      code: 'invalid_payload',
      detail,
    });
  });

  it('only ever touches the caller’s own row; clients cannot write profiles directly', async () => {
    const a = await db.createUser({ nickname: 'Alva' });
    const b = await db.createUser({ nickname: 'Bosse' });
    await update(a, { nickname: 'Ada' });
    expect(await db.sql('select nickname from profiles where id = $1', [b])).toEqual([
      { nickname: 'Bosse' },
    ]);
    await expect(
      db.asUser(a, (q) => q(`update profiles set nickname = 'Hack' where id = $1`, [b])),
    ).rejects.toThrow(/permission denied/);
    expect(await db.asUser(a, (q) => q('select id from profiles'))).toEqual([{ id: a }]);
  });
});

describe('failure helper', () => {
  it('reports a missing detail as null', async () => {
    const fake = {
      rpcError: () => Promise.resolve({ code: 'x', detail: undefined, sqlState: 'P0001' }),
    } as unknown as TestDb;
    expect(await failure(fake, 'u', 'rpc')).toEqual({ code: 'x', detail: null });
  });
});
