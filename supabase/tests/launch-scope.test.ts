import { DEFAULT_CATEGORY_IDS } from '@bokstavsjakt/content';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

// BJ-371 (owner decision 2026-12-10, OQ-86): free-text chat and school packs are hidden at launch.
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const lib = (id: string) => ({ id, name: 'x', custom: false, dict: null });
const base = DEFAULT_CATEGORY_IDS.slice(0, 3).map(lib);
const setFlag = (name: string, value: boolean) =>
  db.sql(
    `update app_config set value = jsonb_set(value, array[$1], to_jsonb($2::boolean)) where key = 'flags'`,
    [name, value],
  );

describe('launch scope flags (BJ-371)', () => {
  it('free-text chat and school packs are off by default and clients see it', async () => {
    const me = await db.createUser();
    const c = await db.rpc<{ flags: Record<string, boolean> }>(me, 'get_app_config', {
      appVersion: '1.0.0',
    });
    expect(c.flags.freeTextChat).toBe(false);
    expect(c.flags.schoolPacks).toBe(false);
  });

  it('a school category is refused while schoolPacks is off, accepted when it is on', async () => {
    const uid = await db.createUser();
    const settings = { categories: [...base, lib('skola.huvudstad')] };
    expect(await failure(db, uid, 'create_room', { settings })).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.3' },
    });
    await setFlag('schoolPacks', true);
    try {
      const s = await db.rpc<{ room: { settings: { categories: { id: string }[] } } }>(
        uid,
        'create_room',
        { settings },
      );
      expect(s.room.settings.categories[3]?.id).toBe('skola.huvudstad');
    } finally {
      await setFlag('schoolPacks', false);
    }
  });

  it('a host cannot switch an open room to a school category while the flag is off', async () => {
    const uid = await db.createUser();
    const s = await db.rpc<{ room: { id: string; stateVersion: number } }>(uid, 'create_room', {
      settings: { categories: base },
    });
    expect(
      await failure(db, uid, 'update_room_settings', {
        roomId: s.room.id,
        settings: { categories: [...base, lib('skola.sprak')] },
      }),
    ).toMatchObject({ code: 'invalid_settings' });
  });
});
