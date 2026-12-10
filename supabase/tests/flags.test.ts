import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const setFlag = (name: string, value: unknown) =>
  db.sql(
    `update app_config set value = jsonb_set(value, array[$1], $2::jsonb) where key = 'flags'`,
    [name, JSON.stringify(value)],
  );
const flag = async (name: string, dflt: boolean) =>
  (await db.sql<{ v: boolean }>('select bj.flag($1, $2) as v', [name, dflt]))[0]?.v;

describe('feature flags in app_config (BJ-331, §14.11)', () => {
  afterEach(async () => {
    await db.sql(
      `update app_config set value = '{"freeTextChat": false, "publicRooms": false, "schoolPacks": false, "seasonalOverride": false}'
        where key = 'flags'`,
    );
  });

  it('defaults: publicRooms off, freeTextChat off (BJ-371), schoolPacks off, seasonalOverride off; clients read them', async () => {
    const me = await db.createUser();
    const c = await db.rpc<{ flags: Record<string, boolean> }>(me, 'get_app_config', {
      appVersion: '1.0.0',
    });
    expect(c.flags).toEqual({
      freeTextChat: false,
      publicRooms: false,
      schoolPacks: false,
      seasonalOverride: false,
    });
    await setFlag('publicRooms', true);
    expect(
      (
        await db.rpc<{ flags: Record<string, boolean> }>(me, 'get_app_config', {
          appVersion: '1.0.0',
        })
      ).flags.publicRooms,
    ).toBe(true);
  });

  it('bj.flag reads a boolean flag; missing or non-boolean values fall back to the default', async () => {
    expect(await flag('publicRooms', true)).toBe(false);
    expect(await flag('nope', true)).toBe(true);
    await setFlag('publicRooms', 'yes');
    expect(await flag('publicRooms', false)).toBe(false);
    await db.sql(`delete from app_config where key = 'flags'`);
    try {
      expect(await flag('freeTextChat', true)).toBe(true);
    } finally {
      await db.sql(`insert into app_config (key, value) values ('flags', '{}')`);
    }
  });

  it('server functions follow the flags: free text chat and the seasonal override', async () => {
    const uid = await db.createUser();
    expect((await db.sql<{ v: boolean }>('select bj.free_text_chat_enabled() as v'))[0]?.v).toBe(
      false,
    );
    await setFlag('freeTextChat', true);
    expect((await db.sql<{ v: boolean }>('select bj.free_text_chat_enabled() as v'))[0]?.v).toBe(
      true,
    );
    await setFlag('freeTextChat', false);
    expect((await db.sql<{ v: boolean }>('select bj.free_text_chat_enabled() as v'))[0]?.v).toBe(
      false,
    );

    const set = (
      await db.sql<{ id: string }>('select id from seasonal_sets order by id limit 1')
    )[0]?.id;
    expect(set).toBeTruthy();
    // A moment when no seasonal window is open for this set.
    const closed = await db.sql<{ v: boolean }>(
      `select bj.seasonal_available($1, t, $2) as v from generate_series(
         '2026-01-01'::timestamptz, '2026-12-31'::timestamptz, interval '7 days') t
        where not bj.season_active($1, t) limit 1`,
      [set, uid],
    );
    expect(closed[0]?.v).toBe(false);
    await setFlag('seasonalOverride', true);
    const open = await db.sql<{ v: boolean }>(
      `select bj.seasonal_available($1, t, $2) as v from generate_series(
         '2026-01-01'::timestamptz, '2026-12-31'::timestamptz, interval '7 days') t
        where not bj.season_active($1, t) limit 1`,
      [set, uid],
    );
    expect(open[0]?.v).toBe(true);
  });
});
