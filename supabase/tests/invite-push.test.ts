import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-241 · Room invite push from a friend (FR-101, ADR 0010). A push token is stored only when the
 * player turns invite pushes on (set_push_token) and is gone when they turn it off or delete their
 * account. Inviting a friend who opted in queues one push in push_outbox, at most one per friend
 * per 10 minutes; the push-sender Edge Function drains the queue with the service role.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const TOKEN = 'ExponentPushToken[abcdefghij0123456789]';
interface Claimed {
  messages: { id: number; token: string; lang: string; payload: Record<string, unknown> }[];
}

async function friends(): Promise<[string, string]> {
  const a = await db.createUser({ nickname: 'Alva' });
  const b = await db.createUser({ nickname: 'Bosse' });
  const snap = await db.rpc<{ room: { id: string; code: string } }>(a, 'create_room', {
    settings: {},
  });
  await db.rpc(b, 'join_room', { code: snap.room.code });
  await db.rpc(b, 'leave_room', { roomId: snap.room.id });
  await db.rpc(a, 'send_friend_request', { userId: b });
  await db.rpc(b, 'respond_friend_request', { userId: a, accept: true });
  return [a, b];
}
const openRoom = async (uid: string) =>
  (await db.rpc<{ room: { id: string; code: string } }>(uid, 'create_room', { settings: {} })).room;
const tokens = async (uid: string) =>
  db.sql<{ token: string; lang: string }>(
    'select token, lang from push_tokens where user_id = $1',
    [uid],
  );
const outbox = async (uid: string) =>
  db.sql<{ payload: Record<string, unknown> }>(
    'select payload from push_outbox where user_id = $1 order by id',
    [uid],
  );
const claim = () =>
  db.asService(
    async (q) =>
      (await q<{ r: Claimed }>(`select public.claim_push_outbox('{}'::jsonb) as r`))[0]?.r,
  );

describe('push tokens (BJ-241 AC1, AC3)', () => {
  it('stores a token only on opt-in, replaces it, and deletes it on opt-out', async () => {
    const me = await db.createUser();
    expect(await tokens(me)).toEqual([]);
    expect(await db.rpc(me, 'set_push_token', { token: TOKEN, lang: 'ro' })).toEqual({ ok: true });
    expect(await tokens(me)).toEqual([{ token: TOKEN, lang: 'ro' }]);
    const next = 'ExponentPushToken[zyxwvutsrq9876543210]';
    await db.rpc(me, 'set_push_token', { token: next, lang: 'sv' });
    expect(await tokens(me)).toEqual([{ token: next, lang: 'sv' }]);
    expect(await db.rpc(me, 'set_push_token', { token: null })).toEqual({ ok: true });
    expect(await tokens(me)).toEqual([]);
  });

  it('refuses anything that is not an Expo push token', async () => {
    const me = await db.createUser();
    for (const token of [
      '',
      'hello',
      'ExponentPushToken[]',
      `ExponentPushToken[${'a'.repeat(300)}]`,
    ])
      expect((await failure(db, me, 'set_push_token', { token })).code).toBe('invalid_payload');
  });

  it('a token moves to the account that registers it last (one device, two accounts)', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await db.rpc(a, 'set_push_token', { token: TOKEN });
    await db.rpc(b, 'set_push_token', { token: TOKEN });
    expect(await tokens(a)).toEqual([]);
    expect((await tokens(b)).map((t) => t.token)).toEqual([TOKEN]);
  });

  it('is deleted with the account, appears in the export and is unreadable by players', async () => {
    const me = await db.createUser();
    await db.rpc(me, 'set_push_token', { token: TOKEN, lang: 'sv' });
    const x = await db.rpc<Record<string, unknown>>(me, 'export_my_data', {});
    expect(x.pushToken).toEqual({ token: TOKEN, lang: 'sv', updatedAt: expect.any(String) });
    await expect(db.asUser(me, (q) => q('select * from push_tokens'))).rejects.toThrow(
      /permission denied/u,
    );
    await expect(db.asUser(me, (q) => q('select * from push_outbox'))).rejects.toThrow(
      /permission denied/u,
    );
    await db.rpc(me, 'delete_my_data', {});
    expect(await tokens(me)).toEqual([]);
  });

  it('the export says null when push is off', async () => {
    const me = await db.createUser();
    expect((await db.rpc<Record<string, unknown>>(me, 'export_my_data', {})).pushToken).toBeNull();
  });
});

describe('invite pushes (BJ-241 AC2)', () => {
  it('queues one push for a friend who opted in, at most once per 10 minutes', async () => {
    const [a, b] = await friends();
    const r = await openRoom(a);
    // Not opted in: nothing is queued.
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect(await outbox(b)).toEqual([]);

    await db.rpc(b, 'set_push_token', { token: TOKEN, lang: 'sv' });
    db.clock.set('2026-12-10T12:00:00Z');
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect(await outbox(b)).toEqual([
      { payload: { kind: 'room_invite', code: r.code, fromNickname: 'Alva' } },
    ]);
    db.clock.set('2026-12-10T12:09:00Z');
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect(await outbox(b)).toHaveLength(1);
    db.clock.set('2026-12-10T12:10:01Z');
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect(await outbox(b)).toHaveLength(2);
  });

  it('never pushes across a block', async () => {
    const [a, b] = await friends();
    await db.rpc(b, 'set_push_token', { token: TOKEN });
    const r = await openRoom(a);
    await db.rpc(b, 'set_block', { userId: a, kind: 'block' });
    expect((await failure(db, a, 'invite_friend', { roomId: r.id, userId: b })).code).toBe(
      'friend_not_allowed',
    );
    expect(await outbox(b)).toEqual([]);
  });

  it('a block drops pushes still waiting in the queue', async () => {
    const [a, b] = await friends();
    await db.rpc(b, 'set_push_token', { token: TOKEN });
    const r = await openRoom(a);
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    await db.rpc(b, 'set_block', { userId: a, kind: 'block' });
    expect(await outbox(b)).toEqual([]);
  });
});

describe('claim_push_outbox (the sender)', () => {
  it('hands the queue to the service role once, with the current token', async () => {
    const [a, b] = await friends();
    await db.rpc(b, 'set_push_token', { token: TOKEN, lang: 'en' });
    const r = await openRoom(a);
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    const first = await claim();
    expect(first?.messages).toEqual([
      {
        id: expect.any(Number),
        token: TOKEN,
        lang: 'en',
        payload: { kind: 'room_invite', code: r.code, fromNickname: 'Alva' },
      },
    ]);
    expect((await claim())?.messages).toEqual([]);
  });

  it('drops queued pushes whose player turned push off, and old ones', async () => {
    const [a, b] = await friends();
    await db.rpc(b, 'set_push_token', { token: TOKEN });
    const r = await openRoom(a);
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    await db.rpc(b, 'set_push_token', { token: null });
    expect(await outbox(b)).toEqual([]);

    await db.rpc(b, 'set_push_token', { token: TOKEN });
    db.clock.set('2026-12-10T12:00:00Z');
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    db.clock.set('2026-12-10T12:16:00Z');
    expect((await claim())?.messages).toEqual([]);
  });

  it('forgets a token Expo reports as unregistered', async () => {
    const me = await db.createUser();
    await db.rpc(me, 'set_push_token', { token: TOKEN });
    await db.asService((q) =>
      q(`select public.drop_push_token($1::jsonb)`, [JSON.stringify({ token: TOKEN })]),
    );
    expect(await tokens(me)).toEqual([]);
  });

  it('players cannot claim the queue or drop tokens', async () => {
    const me = await db.createUser();
    expect((await failure(db, me, 'claim_push_outbox', {})).code).toMatch(/permission denied/u);
    expect((await failure(db, me, 'drop_push_token', { token: TOKEN })).code).toMatch(
      /permission denied/u,
    );
  });
});
