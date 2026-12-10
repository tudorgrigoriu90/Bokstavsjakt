import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  // Free-text chat is off at launch (BJ-371); these tests cover it as if the owner turned it on.
  await db.sql(
    `update app_config set value = jsonb_set(value, '{freeTextChat}', 'true') where key = 'flags'`,
  );
});
afterAll(async () => {
  await db.close();
});
afterEach(async () => {
  await setFlag(true);
});

interface Snap {
  room: { id: string; code: string; settings: { chatMode: string } };
}

const setFlag = (on: boolean) =>
  db.sql(
    `update app_config set value = jsonb_set(value, '{freeTextChat}', to_jsonb($1::boolean))
      where key = 'flags'`,
    [on],
  );
const chatMode = async (roomId: string) =>
  (
    await db.sql<{ m: string }>(`select settings ->> 'chatMode' as m from rooms where id = $1`, [
      roomId,
    ])
  )[0]?.m;
const create = async (chat?: string) => {
  const host = await db.createUser({ ageConfirmed: true });
  const s = await db.rpc<Snap>(host, 'create_room', {
    settings: chat ? { chatMode: chat } : {},
  });
  return { host, roomId: s.room.id, mode: s.room.settings.chatMode };
};

describe('chat modes (BJ-220)', () => {
  it('defaults to phrases; off, phrases and free are accepted', async () => {
    expect((await create()).mode).toBe('phrases');
    for (const m of ['off', 'phrases', 'free']) expect((await create(m)).mode).toBe(m);
  });

  it('an unknown mode is invalid_settings', async () => {
    const host = await db.createUser();
    expect(await failure(db, host, 'create_room', { settings: { chatMode: 'loud' } })).toEqual({
      code: 'invalid_settings',
      detail: { field: 'chatMode' },
    });
  });

  it('with the freeTextChat flag off, free cannot be chosen (create or update)', async () => {
    await setFlag(false);
    const host = await db.createUser({ ageConfirmed: true });
    expect(await failure(db, host, 'create_room', { settings: { chatMode: 'free' } })).toEqual({
      code: 'invalid_settings',
      detail: { field: 'chatMode' },
    });
    const { host: h2, roomId } = await create('phrases');
    expect(
      await failure(db, h2, 'update_room_settings', { roomId, settings: { chatMode: 'free' } }),
    ).toEqual({ code: 'invalid_settings', detail: { field: 'chatMode' } });
    await setFlag(true);
    await db.rpc(h2, 'update_room_settings', { roomId, settings: { chatMode: 'free' } });
    expect(await chatMode(roomId)).toBe('free');
  });

  it('turning the flag off drops open free rooms to phrases with one state_changed', async () => {
    const free = await create('free');
    const off = await create('off');
    const closed = await create('free');
    await db.sql(`update rooms set state = 'CLOSED' where id = $1`, [closed.roomId]);
    await db.clearBroadcasts();
    await setFlag(false);
    expect(await chatMode(free.roomId)).toBe('phrases');
    expect(await chatMode(off.roomId)).toBe('off');
    expect(await chatMode(closed.roomId)).toBe('free');
    const msgs = await db.broadcasts(`room:${free.roomId}`);
    expect(msgs.map((m) => m.payload.type)).toEqual(['state_changed']);
    expect(await db.broadcasts(`room:${off.roomId}`)).toEqual([]);
    // Other config changes do not touch rooms.
    const again = await create('phrases');
    await db.clearBroadcasts();
    await db.sql(`update app_config set value = value where key = 'limits'`);
    expect(await db.broadcasts(`room:${again.roomId}`)).toEqual([]);
  });
});
