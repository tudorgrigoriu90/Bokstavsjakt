import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Snap {
  room: { id: string; state: string; currentRound: number };
  round: { id: string; eligibleReviewers: number } | null;
  players: { userId: string; scoreTotal: number }[];
}

const T0 = Date.parse('2026-12-05T20:00:00Z');
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** Keeps everyone connected and advances at time t. */
async function tick(t: number, uid: string, roomId: string) {
  db.clock.set(new Date(T0 + t * 1000));
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1 and left_at is null', [
    roomId,
    iso(t),
  ]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId });
}

/** 3 players in ANSWERING of round 1 (snabb: deadline t = 63; review 10 s; 2 rounds). */
async function running(settings: object = {}) {
  db.clock.set(new Date(T0));
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', {
    settings: { rounds: 2, timePreset: 'snabb', reviewTimer: 10, ...settings },
  });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 0; i < 2; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  const a = await tick(3, host, roomId);
  expect(a.room.state).toBe('ANSWERING');
  return { host, guests, roomId, code, roundId: a.round?.id as string };
}

/** From ANSWERING of round 1 to LETTER_REVEAL of round 2, with totals 30 / 20 / 10 after round 1. */
async function toRound2(host: string, guests: string[], roomId: string) {
  for (const t of [63, 66, 76, 86, 96, 106, 116, 126, 136, 146]) await tick(t, host, roomId);
  for (const [uid, score] of [
    [host, 30],
    [guests[0], 20],
    [guests[1], 10],
  ] as const) {
    await db.sql('update room_players set score_total = $3 where room_id = $1 and user_id = $2', [
      roomId,
      uid,
      score,
    ]);
  }
  const s = await tick(161, host, roomId);
  expect(s.room).toMatchObject({ state: 'LETTER_REVEAL', currentRound: 2 });
  return s;
}

const scoreOf = (s: Snap, uid: string) => s.players.find((p) => p.userId === uid)?.scoreTotal;

describe('late join (FR-026)', () => {
  it('waits out the running round: no answers, no STOPP, not a reviewer', async () => {
    const { host, roomId, code, roundId } = await running();
    const late = await db.createUser();
    const joined = await db.rpc<Snap>(late, 'join_room', { code });
    expect(joined.players.map((p) => p.userId)).toContain(late);
    expect(
      (
        await db.rpcError(late, 'submit_answers', {
          roomId,
          roundId,
          answers: ['Bil'],
          idempotencyKey: randomUUID(),
        })
      ).code,
    ).toBe('wrong_state');
    expect(
      (
        await db.rpcError(late, 'press_stop', {
          roomId,
          roundId,
          answers: [],
          idempotencyKey: randomUUID(),
        })
      ).code,
    ).toBe('wrong_state');
    await tick(63, host, roomId);
    const v = await tick(66, host, roomId);
    expect(v.room.state).toBe('VALIDATING');
    expect(v.round?.eligibleReviewers).toBe(3);
    expect(
      (
        await db.rpcError(late, 'submit_reviews', {
          roomId,
          roundId,
          categoryIndex: 0,
          reportedUserIds: [],
        })
      ).code,
    ).toBe('wrong_state');
  });

  it("enters at the next LETTER_REVEAL with 0 points ('zero', the default)", async () => {
    const { host, guests, roomId, code } = await running();
    const late = await db.createUser();
    await db.rpc(late, 'join_room', { code });
    const s = await toRound2(host, guests, roomId);
    expect(scoreOf(s, late)).toBe(0);
    const [r] = await db.sql<{ participants: string[] }>(
      'select participants from rounds where room_id = $1 and number = 2',
      [roomId],
    );
    expect(r?.participants).toContain(late);
    expect(
      await db.sql('select waiting from room_players where room_id = $1 and user_id = $2', [
        roomId,
        late,
      ]),
    ).toEqual([{ waiting: false }]);
  });

  it("starts with the current lowest score when lateJoinScore is 'lowest'", async () => {
    const { host, guests, roomId, code } = await running({ lateJoinScore: 'lowest' });
    const late = await db.createUser();
    await db.rpc(late, 'join_room', { code });
    const s = await toRound2(host, guests, roomId);
    expect(scoreOf(s, late)).toBe(10);
  });

  it('a player who left and comes back keeps their score', async () => {
    const { host, guests, roomId, code } = await running({ lateJoinScore: 'lowest' });
    const back = guests[0] as string;
    await db.rpc(back, 'leave_room', { roomId });
    await db.rpc(back, 'join_room', { code });
    const s = await toRound2(host, guests, roomId);
    expect(scoreOf(s, back)).toBe(20);
  });

  it('room capacity still applies', async () => {
    const { roomId, code } = await running();
    await db.sql('update rooms set max_players = 3 where id = $1', [roomId]);
    expect((await db.rpcError(await db.createUser(), 'join_room', { code })).code).toBe(
      'room_full',
    );
  });
});
