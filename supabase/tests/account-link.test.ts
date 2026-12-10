// BJ-137 · Linking a Google account (FR-004). Supabase Auth links the identity to the same auth
// user, so the user id, and with it everything the server keys on it, stays the same.
import { DEFAULT_CATEGORY_IDS } from '@bokstavsjakt/content';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const cats = DEFAULT_CATEGORY_IDS.slice(0, 3).map((id) => ({
  id,
  name: 'x',
  custom: false,
  dict: null,
}));

describe('account linking (BJ-137)', () => {
  it('keeps profile, Pro, stats and saved sets when the user stops being anonymous', async () => {
    const uid = await db.createUser({ nickname: 'Länkad' });
    await db.grant(uid, 'pro');
    await db.rpc(uid, 'save_category_set', { name: 'Mina', categories: cats });
    const snapshot = async () => ({
      profile: await db.rpc(uid, 'ensure_profile', {}),
      entitlements: await db.rpc(uid, 'get_entitlements', {}),
      stats: await db.rpc(uid, 'get_my_stats', {}),
      sets: await db.rpc(uid, 'list_category_sets', {}),
    });
    const before = await snapshot();

    // What Supabase Auth does on linkIdentity: same row, no longer anonymous.
    await db.sql('update auth.users set is_anonymous = false where id = $1', [uid]);

    const after = await snapshot();
    expect(after).toEqual(before);
    expect(after.entitlements).toMatchObject({ pro: true });
  });

  it('no server function treats anonymous and linked users differently', async () => {
    const rows = await db.sql<{ f: string }>(
      `select p.oid::regprocedure::text as f from pg_proc p
        where p.pronamespace in ('public'::regnamespace, 'bj'::regnamespace)
          and p.prosrc ilike '%is_anonymous%'`,
    );
    // The one exception: retention deletes idle anonymous accounts (BJ-392); a linked account
    // can be recovered on a new phone, an anonymous one never again.
    expect(rows).toEqual([{ f: 'bj.retention_job()' }]);
  });
});
