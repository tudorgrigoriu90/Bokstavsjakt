import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

// BJ-401 · review groups are computed once per category (when it opens) and read by get_review.

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Snap {
  room: { id: string; code: string; state: string; stateVersion: number };
}
interface Review {
  categoryIndex: number;
  groups: { key: string; userIds: string[] }[];
}

const T0 = Date.parse('2026-12-04T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

async function tick(t: number, uid: string, roomId: string) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  const [r] = await db.sql<{ v: number }>('select state_version as v from rooms where id = $1', [
    roomId,
  ]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId, expectedVersion: r?.v });
}

/** `n` players in VALIDATING; player i answered `answer(i)` in every category (letter B). */
async function validating(n: number, answer: (i: number) => string) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
  const roomId = s.room.id;
  const players = [host];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    await db.sql(
      `insert into room_players (room_id, user_id, nickname, avatar, last_seen_at)
       values ($1, $2, $3, 'av01', $4)`,
      [roomId, g, `Spelare${i}`, iso(0)],
    );
    players.push(g);
  }
  await db.sql('update rooms set max_players = $2 where id = $1', [roomId, Math.max(n, 8)]);
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
  await tick(3, host, roomId);
  const [round] = await db.sql<{ id: string }>('select id from rounds where room_id = $1', [
    roomId,
  ]);
  const roundId = (round as { id: string }).id;
  at(10);
  for (const [i, uid] of players.entries()) {
    await db.rpc(uid, 'submit_answers', {
      roomId,
      roundId,
      answers: Array(8).fill(answer(i)),
      idempotencyKey: randomUUID(),
    });
  }
  await tick(93, host, roomId);
  expect((await tick(96, host, roomId)).room.state).toBe('VALIDATING');
  return { players, roomId, roundId };
}

const cached = (roundId: string) =>
  db.sql<{ i: number }>(
    'select category_index as i from review_group_cache where round_id = $1 order by 1',
    [roundId],
  );

describe('review group cache (BJ-401)', () => {
  it('stores the groups when a category opens; get_review reads them', async () => {
    const { players, roomId, roundId } = await validating(
      3,
      (i) => ['Banan', 'banan', 'Bil'][i] as string,
    );
    expect(await cached(roundId)).toEqual([{ i: 0 }]);
    // The stored copy is what get_review shows (a tampered copy proves it is read, not recomputed).
    await db.sql(
      `update review_group_cache set groups = '[]' where round_id = $1 and category_index = 0`,
      [roundId],
    );
    const r = await db.rpc<Review>(players[0] as string, 'get_review', {
      roomId,
      roundId,
      categoryIndex: 0,
    });
    expect(r.groups).toEqual([]);
  });

  it('the next category is stored when it opens', async () => {
    const { players, roomId, roundId } = await validating(2, () => 'Bil');
    at(100);
    for (const uid of players) {
      await db.rpc(uid, 'submit_reviews', {
        roomId,
        roundId,
        categoryIndex: 0,
        reportedUserIds: [],
      });
    }
    expect(await cached(roundId)).toEqual([{ i: 0 }, { i: 1 }]);
  });

  it('a deleted answer drops the stored groups of its category (no stale display text)', async () => {
    const { players, roundId } = await validating(2, () => 'Bil');
    await db.sql('delete from answers where round_id = $1 and user_id = $2', [roundId, players[1]]);
    expect(await cached(roundId)).toEqual([]);
  });

  it('50 players with long distinct answers: opening and reading stay fast', async () => {
    const long = (i: number) => `B${'abcdefghijklmnopqrstuvwxyz'.slice(i % 20)}${i}`.slice(0, 38);
    const { players, roomId, roundId } = await validating(50, long);
    const start = Date.now();
    for (const uid of players.slice(0, 10)) {
      const r = await db.rpc<Review>(uid, 'get_review', { roomId, roundId, categoryIndex: 0 });
      expect(r.groups.length).toBeGreaterThan(0);
    }
    expect(Date.now() - start).toBeLessThan(3000);
  }, 120_000);

  it('group_normalized skips pairs of different lengths (the typo rule needs equal ones)', async () => {
    const [r] = await db.sql<{ g: unknown }>(
      `select bj.group_normalized(array['bananer', 'banaenr', 'bananerxyz', 'bananerx', 'bananer']) as g`,
    );
    expect(r?.g).toEqual([
      { key: 'bananer', members: [0, 1, 4] },
      { key: 'bananerxyz', members: [2] },
      { key: 'bananerx', members: [3] },
    ]);
  });
});
