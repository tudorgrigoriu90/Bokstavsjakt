import { randomUUID } from 'node:crypto';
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

describe('failure helper', () => {
  it('reports a missing detail as null', async () => {
    const fake = {
      rpcError: () => Promise.resolve({ code: 'x', detail: undefined, sqlState: 'P0001' }),
    } as unknown as TestDb;
    expect(await failure(fake, 'u', 'rpc')).toEqual({ code: 'x', detail: null });
  });
});
