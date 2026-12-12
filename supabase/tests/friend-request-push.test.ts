import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-454 · A friend request reaches the other player as a push when they turned friend
 * notifications on (the BJ-241 switch and token), at most one per sender per day, never across a
 * block. The push-sender Edge Function sends it like a room invite.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const TOKEN = 'ExponentPushToken[frq0123456789abcdef]';
let n = 0;
const token = () => `ExponentPushToken[frq${String(++n).padStart(6, '0')}abcdefgh]`;

async function coPlayers(): Promise<[string, string]> {
  const a = await db.createUser({ nickname: 'Alva' });
  const b = await db.createUser({ nickname: 'Bosse' });
  const snap = await db.rpc<{ room: { id: string; code: string } }>(a, 'create_room', {
    settings: {},
  });
  await db.rpc(b, 'join_room', { code: snap.room.code });
  return [a, b];
}
const outbox = async (uid: string) =>
  db.sql<{ payload: Record<string, unknown> }>(
    'select payload from push_outbox where user_id = $1 order by id',
    [uid],
  );

describe('friend request push (BJ-454)', () => {
  it('queues one push for an opted-in player, with the sender nickname', async () => {
    const [a, b] = await coPlayers();
    await db.rpc(b, 'set_push_token', { token: token(), lang: 'sv' });
    expect(await db.rpc(a, 'send_friend_request', { userId: b })).toEqual({ status: 'pending' });
    expect(await outbox(b)).toEqual([
      { payload: { kind: 'friend_request', fromNickname: 'Alva' } },
    ]);
  });

  it('nothing for a player who never opted in, and nothing when the request is accepted', async () => {
    const [a, b] = await coPlayers();
    await db.rpc(a, 'send_friend_request', { userId: b });
    expect(await outbox(b)).toEqual([]);
    await db.rpc(a, 'set_push_token', { token: token(), lang: 'sv' });
    // b asking back accepts at once: no request to tell a about.
    expect(await db.rpc(b, 'send_friend_request', { userId: a })).toEqual({ status: 'accepted' });
    expect(await outbox(a)).toEqual([]);
  });

  it('at most one per sender per day, even after a cancel and a new request', async () => {
    const [a, b] = await coPlayers();
    await db.rpc(b, 'set_push_token', { token: TOKEN, lang: 'ro' });
    db.clock.set('2026-12-12T10:00:00Z');
    await db.rpc(a, 'send_friend_request', { userId: b });
    await db.rpc(a, 'remove_friend', { userId: b });
    db.clock.set('2026-12-12T20:00:00Z');
    await db.rpc(a, 'send_friend_request', { userId: b });
    expect(await outbox(b)).toHaveLength(1);
    await db.rpc(a, 'remove_friend', { userId: b });
    db.clock.set('2026-12-13T10:00:01Z');
    await db.rpc(a, 'send_friend_request', { userId: b });
    expect(await outbox(b)).toHaveLength(2);
  });

  it('a block drops a queued request push', async () => {
    const [a, b] = await coPlayers();
    await db.rpc(b, 'set_push_token', { token: token(), lang: 'sv' });
    await db.rpc(a, 'send_friend_request', { userId: b });
    await db.rpc(b, 'set_block', { userId: a, kind: 'block' });
    expect(await outbox(b)).toEqual([]);
  });
});
