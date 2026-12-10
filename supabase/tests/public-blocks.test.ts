import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-381 (audit REV-6) · A public room is never offered to, or joinable by, a player who blocked
 * or was blocked by anyone seated there, not only the host (FR-092).
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.sql(
    `update app_config set value = jsonb_set(value, '{publicRooms}', 'true') where key = 'flags'`,
  );
});
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.sql(`update rooms set state = 'CLOSED', closed_at = now() where state <> 'CLOSED'`);
});

interface Snap {
  room: { id: string; code: string };
}
const adult = () => db.createUser({ ageConfirmed: true });
const quick = (uid: string) => db.rpc<Snap>(uid, 'quick_play', { lang: 'sv' });
const listed = async (uid: string) =>
  (await db.rpc<{ rooms: { code: string }[] }>(uid, 'list_public_rooms', { lang: 'sv' })).rooms.map(
    (r) => r.code,
  );

/** A public room with a host and one seated guest. */
const roomWithGuest = async () => {
  const host = await adult();
  const room = await quick(host);
  const guest = await adult();
  expect((await quick(guest)).room.id).toBe(room.room.id);
  return { room: room.room, guest };
};

describe.each([
  ['the seated guest blocked me', true],
  ['I blocked the seated guest', false],
])('when %s', (_label, guestBlocks) => {
  const block = async (guest: string, me: string) =>
    guestBlocks
      ? db.rpc(guest, 'set_block', { userId: me, kind: 'block' })
      : db.rpc(me, 'set_block', { userId: guest, kind: 'block' });

  it('quick_play and the list skip the room (AC1)', async () => {
    const { room, guest } = await roomWithGuest();
    const me = await adult();
    await block(guest, me);
    expect(await listed(me)).not.toContain(room.code);
    expect((await quick(me)).room.id).not.toBe(room.id);
  });

  it('joining by code is refused with blocked (AC2)', async () => {
    const { room, guest } = await roomWithGuest();
    const me = await adult();
    await block(guest, me);
    expect((await db.rpcError(me, 'join_room', { code: room.code })).code).toBe('blocked');
  });
});

it('a block with someone who already left does not matter', async () => {
  const { room, guest } = await roomWithGuest();
  const me = await adult();
  await db.rpc(guest, 'set_block', { userId: me, kind: 'block' });
  await db.rpc(guest, 'leave_room', { roomId: room.id });
  expect(await listed(me)).toContain(room.code);
  expect((await db.rpc<Snap>(me, 'join_room', { code: room.code })).room.id).toBe(room.id);
});
