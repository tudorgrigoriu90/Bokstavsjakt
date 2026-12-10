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
  room: { id: string; state: string; stateVersion: number };
  round: { id: string; reviewCategoryIndex: number | null; reviewDeadlineAt: string | null } | null;
}
interface Progress {
  doneCount: number;
  eligible: number;
}

const T0 = Date.parse('2026-12-04T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/**
 * A room of `n` players in VALIDATING (category 0 since t = 96) where player i answered
 * `answers[i]` for every category (letter B). Review timer from `settings` (default 20 s).
 */
async function validating(n: number, answers: string[] = [], settings: object = {}) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  // Up to 50 players: join directly (join_room's rate limits are not under test here).
  const players = [host];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    if (i < 8) {
      await db.rpc(g, 'join_room', { code });
    } else {
      await db.sql(
        `insert into room_players (room_id, user_id, nickname, avatar, last_seen_at)
         values ($1, $2, $3, 'av01', $4)`,
        [roomId, g, `Spelare${i}`, iso(0)],
      );
    }
    players.push(g);
  }
  if (n > 8) await db.sql('update rooms set max_players = $2 where id = $1', [roomId, n]);
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
  await tick(3, host, roomId);
  const round = await db.sql<{ id: string }>('select id from rounds where room_id = $1', [roomId]);
  const roundId = (round[0] as { id: string }).id;
  for (const [i, a] of answers.entries()) {
    at(10);
    await db.rpc(players[i] as string, 'submit_answers', {
      roomId,
      roundId,
      answers: Array(8).fill(a),
      idempotencyKey: randomUUID(),
    });
  }
  await tick(93, host, roomId);
  const v = await tick(96, host, roomId);
  expect(v.room.state).toBe('VALIDATING');
  return { players, roomId, roundId };
}

/** Keeps everyone connected and advances at time t. */
async function tick(t: number, uid: string, roomId: string) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId });
}

const review = (uid: string, roomId: string, roundId: string) =>
  db.rpc<Progress>(uid, 'submit_reviews', {
    roomId,
    roundId,
    categoryIndex: 0,
    reportedUserIds: [],
  });

const report = (uid: string, roomId: string, roundId: string, userId: string, reported = true) =>
  db.rpc<{ ok: boolean }>(uid, 'set_report', {
    roomId,
    roundId,
    categoryIndex: 0,
    userId,
    reported,
  });

const verdict = async (roundId: string, userId: string) =>
  (
    await db.sql<{ is_valid: boolean; report_count: number }>(
      `select is_valid, report_count from answers
        where round_id = $1 and user_id = $2 and category_index = 0`,
      [roundId, userId],
    )
  )[0];

// BJ-375 (audit DB-1, owner decision OQ-88): every report tap is stored at once and counts when
// the timer closes the category, whether or not the reviewer pressed "Klar".
describe('set_report (BJ-375)', () => {
  it('reports count at the timer although nobody pressed Klar', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bergen', 'Bodø', 'Bxyz']);
    const [a, b, c] = players as [string, string, string];
    expect(await report(a, roomId, roundId, c)).toEqual({ ok: true });
    expect(await report(b, roomId, roundId, c)).toEqual({ ok: true });
    await report(b, roomId, roundId, c); // a retry changes nothing
    await tick(117, a, roomId); // review timer: 96 + 20 s
    expect(await verdict(roundId, c)).toEqual({ is_valid: false, report_count: 2 });
  });

  it('undoing a tap removes the report', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bergen', 'Bodø', 'Bxyz']);
    const [a, b, c] = players as [string, string, string];
    await report(a, roomId, roundId, c);
    await report(a, roomId, roundId, c, false);
    await report(a, roomId, roundId, c, false); // idempotent
    await tick(117, b, roomId);
    expect(await verdict(roundId, c)).toEqual({ is_valid: true, report_count: 0 });
  });

  it('Klar still advances early and keeps the taps already sent', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bergen', 'Bodø', 'Bxyz']);
    const [a, b, c] = players as [string, string, string];
    await report(a, roomId, roundId, c);
    await report(b, roomId, roundId, c);
    for (const u of [a, b, c]) await review(u, roomId, roundId);
    expect(await verdict(roundId, c)).toEqual({ is_valid: false, report_count: 2 });
  });

  it('own answers, auto-invalid answers and closed categories are refused', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bergen', 'Bodø', '']);
    const [a, b, c] = players as [string, string, string];
    expect(
      (
        await db.rpcError(a, 'set_report', {
          roomId,
          roundId,
          categoryIndex: 0,
          userId: a,
          reported: true,
        })
      ).code,
    ).toBe('invalid_payload');
    expect(
      (
        await db.rpcError(a, 'set_report', {
          roomId,
          roundId,
          categoryIndex: 0,
          userId: c,
          reported: true,
        })
      ).code,
    ).toBe('invalid_payload');
    expect(
      (
        await db.rpcError(a, 'set_report', {
          roomId,
          roundId,
          categoryIndex: 1,
          userId: b,
          reported: true,
        })
      ).code,
    ).toBe('wrong_state');
    await tick(117, a, roomId);
    expect(
      (
        await db.rpcError(a, 'set_report', {
          roomId,
          roundId,
          categoryIndex: 0,
          userId: b,
          reported: true,
        })
      ).code,
    ).toBe('too_late');
    expect(
      (
        await db.rpcError(await db.createUser(), 'set_report', {
          roomId,
          roundId,
          categoryIndex: 1,
          userId: b,
          reported: true,
        })
      ).code,
    ).toBe('not_member');
  });
});
