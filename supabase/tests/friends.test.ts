import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-223 · Friends list with room invites (FR-084). A player can ask anyone they shared a room
 * with in the last 30 days to be friends. The other side accepts or declines, and either can remove
 * the friendship. Friends can invite each other to a room they sit in. Blocks keep people apart:
 * no request, no invite, and a block ends the friendship.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Person {
  userId: string;
  nickname: string;
  avatar: string;
}
interface Friends {
  friends: (Person & { since: string })[];
  incoming: (Person & { createdAt: string })[];
  outgoing: (Person & { createdAt: string })[];
  suggestions: (Person & { lastPlayedAt: string })[];
}
interface Invites {
  invites: (Person & { roomId: string; code: string; createdAt: string })[];
}

const friends = (uid: string) => db.rpc<Friends>(uid, 'get_friends', {});
const ask = (uid: string, userId: string) =>
  db.rpc<{ status: 'pending' | 'accepted' }>(uid, 'send_friend_request', { userId });
const answer = (uid: string, userId: string, accept: boolean) =>
  db.rpc(uid, 'respond_friend_request', { userId, accept });
const remove = (uid: string, userId: string) => db.rpc(uid, 'remove_friend', { userId });
const invites = (uid: string) => db.rpc<Invites>(uid, 'get_room_invites', {});
const block = (uid: string, userId: string, kind: 'mute' | 'block' = 'block') =>
  db.rpc(uid, 'set_block', { userId, kind });

/** `host` opens a room and every guest sits down in it. */
async function room(host: string, ...guests: string[]): Promise<{ id: string; code: string }> {
  const snap = await db.rpc<{ room: { id: string; code: string } }>(host, 'create_room', {
    settings: {},
  });
  for (const g of guests) await db.rpc(g, 'join_room', { code: snap.room.code });
  return snap.room;
}
const leave = (uid: string, roomId: string) => db.rpc(uid, 'leave_room', { roomId });

/** Two players who shared a room and are now friends. */
async function pair(): Promise<[string, string]> {
  const a = await db.createUser({ nickname: 'Alva' });
  const b = await db.createUser({ nickname: 'Bosse' });
  const r = await room(a, b);
  await leave(b, r.id);
  await leave(a, r.id);
  await ask(a, b);
  await answer(b, a, true);
  return [a, b];
}

describe('friends (BJ-223)', () => {
  it('suggests recent co-players and turns a request into a friendship (AC1)', async () => {
    const a = await db.createUser({ nickname: 'Alva' });
    const b = await db.createUser({ nickname: 'Bosse' });
    const stranger = await db.createUser({ nickname: 'Okänd' });
    expect(await friends(a)).toEqual({ friends: [], incoming: [], outgoing: [], suggestions: [] });
    const r = await room(a, b);
    await leave(b, r.id);

    expect((await friends(a)).suggestions).toEqual([
      {
        userId: b,
        nickname: 'Bosse',
        avatar: expect.any(String),
        lastPlayedAt: expect.any(String),
      },
    ]);
    // Only people you played with: no requests to strangers.
    expect((await failure(db, a, 'send_friend_request', { userId: stranger })).code).toBe(
      'friend_not_allowed',
    );
    expect((await failure(db, a, 'send_friend_request', { userId: a })).code).toBe(
      'invalid_payload',
    );

    expect(await ask(a, b)).toEqual({ status: 'pending' });
    expect(await ask(a, b)).toEqual({ status: 'pending' }); // idempotent
    expect((await friends(a)).outgoing.map((p) => p.userId)).toEqual([b]);
    expect((await friends(a)).suggestions).toEqual([]);
    expect((await friends(b)).incoming).toEqual([
      { userId: a, nickname: 'Alva', avatar: expect.any(String), createdAt: expect.any(String) },
    ]);

    expect(await answer(b, a, true)).toEqual({ ok: true });
    const fa = await friends(a);
    expect(fa.friends).toEqual([
      { userId: b, nickname: 'Bosse', avatar: expect.any(String), since: expect.any(String) },
    ]);
    expect(fa.outgoing).toEqual([]);
    expect((await friends(b)).friends.map((p) => p.userId)).toEqual([a]);
    expect((await friends(b)).incoming).toEqual([]);
    // Asking a friend again changes nothing.
    expect(await ask(b, a)).toEqual({ status: 'accepted' });
  });

  it('a request both ways becomes a friendship at once', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await room(a, b);
    expect(await ask(a, b)).toEqual({ status: 'pending' });
    expect(await ask(b, a)).toEqual({ status: 'accepted' });
    expect((await friends(a)).friends.map((p) => p.userId)).toEqual([b]);
  });

  it('declines, cancels and removes (AC1)', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await room(a, b);
    await ask(a, b);
    expect(await answer(b, a, false)).toEqual({ ok: true });
    expect(await friends(a)).toMatchObject({ friends: [], outgoing: [] });
    expect((await friends(b)).incoming).toEqual([]);
    // Nothing left to answer.
    expect((await failure(db, b, 'respond_friend_request', { userId: a, accept: true })).code).toBe(
      'invalid_payload',
    );

    // The sender can cancel a pending request.
    await ask(a, b);
    expect(await remove(a, b)).toEqual({ ok: true });
    expect((await friends(b)).incoming).toEqual([]);

    const [c, d] = await pair();
    expect(await remove(d, c)).toEqual({ ok: true });
    expect((await friends(c)).friends).toEqual([]);
    expect(await remove(d, c)).toEqual({ ok: true }); // idempotent
  });

  it('only suggests co-players from the last 30 days', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    db.clock.set('2026-11-01T12:00:00Z');
    const r = await room(a, b);
    await leave(b, r.id);
    await leave(a, r.id);
    db.clock.set('2026-12-02T12:00:00Z');
    expect((await friends(a)).suggestions).toEqual([]);
    expect((await failure(db, a, 'send_friend_request', { userId: b })).code).toBe(
      'friend_not_allowed',
    );
  });

  it('respects blocks: no suggestion, no request, and a block ends the friendship', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await room(a, b);
    await block(b, a);
    expect((await friends(a)).suggestions).toEqual([]);
    expect((await failure(db, a, 'send_friend_request', { userId: b })).code).toBe(
      'friend_not_allowed',
    );
    expect((await failure(db, b, 'send_friend_request', { userId: a })).code).toBe(
      'friend_not_allowed',
    );

    const [c, d] = await pair();
    await block(c, d, 'mute'); // muting is not blocking
    expect((await friends(d)).friends).toHaveLength(1);
    await block(c, d);
    expect((await friends(c)).friends).toEqual([]);
    expect((await friends(d)).friends).toEqual([]);
  });

  it('caps friends and open requests at 100', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await room(a, b);
    await db.sql(
      `with u as (insert into auth.users (id) select gen_random_uuid() from generate_series(1, 100)
                  returning id),
            p as (insert into public.profiles (id, nickname, avatar)
                  select id, 'Xx', 'fox' from u returning id)
       insert into public.friendships (requester_id, addressee_id, status, created_at)
       select $1, id, 'accepted', now() from p`,
      [a],
    );
    expect((await failure(db, a, 'send_friend_request', { userId: b })).code).toBe('friend_limit');
  });

  it('nobody reads the tables directly', async () => {
    const a = await db.createUser();
    await expect(db.asUser(a, (q) => q('select * from friendships'))).rejects.toThrow(
      /permission denied/u,
    );
    await expect(db.asUser(a, (q) => q('select * from room_invites'))).rejects.toThrow(
      /permission denied/u,
    );
  });
});

describe('room invites (BJ-223 AC2)', () => {
  it('a friend is invited to my room and sees the invite until they join', async () => {
    const [a, b] = await pair();
    const r = await room(a);
    expect(await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b })).toEqual({ ok: true });
    expect(await invites(b)).toEqual({
      invites: [
        {
          roomId: r.id,
          code: r.code,
          userId: a,
          nickname: 'Alva',
          avatar: expect.any(String),
          createdAt: expect.any(String),
        },
      ],
    });
    // Inviting again only refreshes the invite.
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect((await invites(b)).invites).toHaveLength(1);

    await db.rpc(b, 'join_room', { code: r.code });
    expect((await invites(b)).invites).toEqual([]);
  });

  it('can be dismissed and runs out after an hour or when the room closes', async () => {
    const [a, b] = await pair();
    const r = await room(a);
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    expect(await db.rpc(b, 'dismiss_room_invite', { roomId: r.id, userId: a })).toEqual({
      ok: true,
    });
    expect((await invites(b)).invites).toEqual([]);

    db.clock.set(new Date(Date.now() + 1000).toISOString());
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    db.clock.set(new Date(Date.now() + 61 * 60_000).toISOString());
    expect((await invites(b)).invites).toEqual([]);
    db.clock.reset();

    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    await leave(a, r.id); // empty room closes
    expect((await invites(b)).invites).toEqual([]);
  });

  it('only friends, only from a seat, and never across a block', async () => {
    const [a, b] = await pair();
    const c = await db.createUser();
    const r = await room(a);
    expect((await failure(db, a, 'invite_friend', { roomId: r.id, userId: c })).code).toBe(
      'friend_not_allowed',
    );
    // b is not in the room, so b cannot invite a to it.
    expect((await failure(db, b, 'invite_friend', { roomId: r.id, userId: a })).code).toBe(
      'not_member',
    );

    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });
    await block(b, a);
    expect((await invites(b)).invites).toEqual([]);
    expect((await failure(db, a, 'invite_friend', { roomId: r.id, userId: b })).code).toBe(
      'friend_not_allowed',
    );
  });

  it('a guest cannot invite a friend the host has blocked', async () => {
    const [a, b] = await pair();
    const host = await db.createUser();
    await db.rpc(host, 'set_block', { userId: b, kind: 'block' });
    const r = await room(host, a);
    expect((await failure(db, a, 'invite_friend', { roomId: r.id, userId: b })).code).toBe(
      'friend_not_allowed',
    );
  });
});

describe('friends and personal data (BJ-223 AC3)', () => {
  it('the export lists friends, requests and invites', async () => {
    const [a, b] = await pair();
    const c = await db.createUser();
    await room(c, a);
    await ask(c, a);
    const r = await room(a);
    await db.rpc(a, 'invite_friend', { roomId: r.id, userId: b });

    const x = await db.rpc<Record<string, unknown>>(a, 'export_my_data', {});
    expect(x.friends).toEqual([
      { userId: b, status: 'accepted', requestedByMe: true, createdAt: expect.any(String) },
      { userId: c, status: 'pending', requestedByMe: false, createdAt: expect.any(String) },
    ]);
    expect(x.roomInvites).toEqual([
      { roomId: r.id, fromUserId: a, toUserId: b, createdAt: expect.any(String) },
    ]);
  });

  it('"Radera mina data" removes friendships and invites on both sides', async () => {
    const [a, b] = await pair();
    const r = await room(b);
    await db.rpc(b, 'invite_friend', { roomId: r.id, userId: a });
    await db.rpc(a, 'delete_my_data', {});
    const left = await db.sql<{ n: number }>(
      `select (select count(*) from friendships where $1 in (requester_id, addressee_id))
            + (select count(*) from room_invites where $1 in (from_id, to_id)) as n`,
      [a],
    );
    expect(Number(left[0]?.n)).toBe(0);
    expect((await friends(b)).friends).toEqual([]);
  });
});
