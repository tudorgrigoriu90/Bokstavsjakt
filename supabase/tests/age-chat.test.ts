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

interface Snap {
  room: { id: string; code: string; stateVersion: number; settings: { chatMode: string } };
}

const chatMode = async (roomId: string) =>
  (
    await db.sql<{ m: string }>(`select settings ->> 'chatMode' as m from rooms where id = $1`, [
      roomId,
    ])
  )[0]?.m;

async function freeRoom() {
  const host = await db.createUser({ ageConfirmed: true });
  const s = await db.rpc<Snap>(host, 'create_room', { settings: { chatMode: 'free' } });
  return { host, roomId: s.room.id, code: s.room.code };
}

describe('13+ confirmation and free-text chat (BJ-135, OQ-15)', () => {
  it('an unconfirmed host cannot create a free-text room', async () => {
    const host = await db.createUser({ ageConfirmed: false });
    expect(await failure(db, host, 'create_room', { settings: { chatMode: 'free' } })).toEqual({
      code: 'invalid_settings',
      detail: { field: 'chatMode' },
    });
    const s = await db.rpc<Snap>(host, 'create_room', { settings: { chatMode: 'phrases' } });
    expect(s.room.settings.chatMode).toBe('phrases');
  });

  it('confirmed players keep a free-text room free', async () => {
    const { roomId, code } = await freeRoom();
    const guest = await db.createUser({ ageConfirmed: true });
    await db.rpc(guest, 'join_room', { code });
    expect(await chatMode(roomId)).toBe('free');
  });

  it('an unconfirmed player joining drops the room to phrases and broadcasts it', async () => {
    const { roomId, code } = await freeRoom();
    await db.clearBroadcasts();
    const kid = await db.createUser({ ageConfirmed: false });
    const s = await db.rpc<Snap>(kid, 'join_room', { code });
    expect(s.room.settings.chatMode).toBe('phrases');
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.payload.type)).toEqual(['state_changed', 'player_joined']);
    const changed = msgs[0]?.payload.payload as Snap;
    expect(changed.room.settings.chatMode).toBe('phrases');
    expect(msgs[1]?.payload.stateVersion).toBe((msgs[0]?.payload.stateVersion as number) + 1);
  });

  it('the host cannot switch back to free while the unconfirmed player is present', async () => {
    const { host, roomId, code } = await freeRoom();
    const kid = await db.createUser({ ageConfirmed: false });
    await db.rpc(kid, 'join_room', { code });
    expect(
      await failure(db, host, 'update_room_settings', { roomId, settings: { chatMode: 'free' } }),
    ).toEqual({ code: 'invalid_settings', detail: { field: 'chatMode' } });
    // Other edits still work while the room is in phrases mode.
    await db.rpc(host, 'update_room_settings', { roomId, settings: { rounds: 3 } });
    await db.rpc(kid, 'leave_room', { roomId });
    await db.rpc(host, 'update_room_settings', { roomId, settings: { chatMode: 'free' } });
    expect(await chatMode(roomId)).toBe('free');
  });

  it('withdrawing the confirmation in Settings drops the rooms one is in', async () => {
    const { roomId, code } = await freeRoom();
    const guest = await db.createUser({ ageConfirmed: true });
    await db.rpc(guest, 'join_room', { code });
    await db.clearBroadcasts();
    await db.rpc(guest, 'update_profile', { ageConfirmed: true });
    expect(await chatMode(roomId)).toBe('free');
    await db.rpc(guest, 'update_profile', { ageConfirmed: false });
    expect(await chatMode(roomId)).toBe('phrases');
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.payload.type)).toEqual(['state_changed']);
  });

  it('a player who left does not count, and closed rooms are left alone', async () => {
    const { host, roomId, code } = await freeRoom();
    const guest = await db.createUser({ ageConfirmed: true });
    await db.rpc(guest, 'join_room', { code });
    await db.rpc(guest, 'leave_room', { roomId });
    await db.rpc(guest, 'update_profile', { ageConfirmed: false });
    expect(await chatMode(roomId)).toBe('free');
    await db.rpc(host, 'close_room', { roomId });
    await db.rpc(host, 'update_profile', { ageConfirmed: false });
    expect(await chatMode(roomId)).toBe('free');
  });
});
