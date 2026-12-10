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
  const [r] = await db.sql<{ v: number }>('select state_version as v from rooms where id = $1', [
    roomId,
  ]);
  // As the app does: with the version it shows (host powers need it, BJ-400).
  return db.rpc<Snap>(uid, 'advance_room', { roomId, expectedVersion: r?.v });
}

const review = (
  uid: string,
  roomId: string,
  roundId: string,
  reported: string[] = [],
  categoryIndex = 0,
) =>
  db.rpc<Progress>(uid, 'submit_reviews', {
    roomId,
    roundId,
    categoryIndex,
    reportedUserIds: reported,
  });
const reviewError = (uid: string, p: object) => db.rpcError(uid, 'submit_reviews', p);

const reports = (roundId: string) =>
  db.sql<{ answer_user_id: string; reporter_id: string }>(
    `select answer_user_id, reporter_id from answer_reports where round_id = $1 and category_index = 0
      order by answer_user_id::text collate "C", reporter_id::text collate "C"`,
    [roundId],
  );

const progress = async (roomId: string) =>
  (await db.broadcasts(`room:${roomId}`))
    .filter((m) => m.event === 'review_progress')
    .map(
      (m) => m.payload.payload as { categoryIndex: number; doneCount: number; eligible: number },
    );

describe('submit_reviews', () => {
  it('records reports once, ignores self and auto-invalid answers, idempotent per player', async () => {
    const { players, roomId, roundId } = await validating(4, ['Bil', 'Båt', 'Ale', '']);
    const [p0, p1, p2, p3] = players as [string, string, string, string];
    at(100);
    expect(await review(p0, roomId, roundId, [p0, p1, p2, p3, p1])).toEqual({
      doneCount: 1,
      eligible: 4,
    });
    // p0's own answer, p2's wrong-letter answer and p3's empty answer are not reportable.
    expect(await reports(roundId)).toEqual([{ answer_user_id: p1, reporter_id: p0 }]);
    // A second request from p0 changes nothing.
    expect(await review(p0, roomId, roundId, [p3])).toEqual({ doneCount: 1, eligible: 4 });
    expect(await reports(roundId)).toHaveLength(1);
    const outsider = randomUUID();
    expect(await review(p1, roomId, roundId, [outsider, p0])).toEqual({
      doneCount: 2,
      eligible: 4,
    });
    expect(await reports(roundId)).toHaveLength(2);
  });

  it('each Klar of a small room broadcasts review_progress; the last one closes the category', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bil', 'Båt', 'Buss']);
    await db.clearBroadcasts();
    at(100);
    for (const p of players) await review(p, roomId, roundId);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual([
      'review_progress',
      'review_progress',
      'review_progress',
      'state_changed',
    ]);
    expect(await progress(roomId)).toEqual([
      { categoryIndex: 0, doneCount: 1, eligible: 3 },
      { categoryIndex: 0, doneCount: 2, eligible: 3 },
      { categoryIndex: 0, doneCount: 3, eligible: 3 },
    ]);
    const s = await db.rpc<Snap>(players[0] as string, 'get_room_snapshot', { roomId });
    expect(s.round).toMatchObject({ reviewCategoryIndex: 1, reviewDeadlineAt: iso(120) });
    // The closed category is too late now; the next one is open.
    expect(
      (
        await reviewError(players[0] as string, {
          roomId,
          roundId,
          categoryIndex: 0,
          reportedUserIds: [],
        })
      ).code,
    ).toBe('too_late');
    expect(await review(players[0] as string, roomId, roundId, [], 1)).toEqual({
      doneCount: 1,
      eligible: 3,
    });
  });

  it('review_progress is coalesced to 10 % milestones in a 50-player room (≤ 10 per category)', async () => {
    const { players, roomId, roundId } = await validating(50);
    await db.clearBroadcasts();
    at(100);
    for (const p of players) await review(p, roomId, roundId);
    const sent = await progress(roomId);
    expect(sent.map((m) => m.doneCount)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
    expect(sent.every((m) => m.eligible === 50)).toBe(true);
  });

  it('milestones round up: 13 eligible → ceil(k·13/10), final count always sent', async () => {
    const { players, roomId, roundId } = await validating(13);
    await db.clearBroadcasts();
    at(100);
    for (const p of players) await review(p, roomId, roundId);
    expect((await progress(roomId)).map((m) => m.doneCount)).toEqual([
      2, 3, 4, 6, 7, 8, 10, 11, 12, 13,
    ]);
  });

  it('the review timer closes the category; a late Klar is too_late', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bil'], { reviewTimer: 10 });
    at(105.9);
    expect(await review(players[1] as string, roomId, roundId)).toEqual({
      doneCount: 1,
      eligible: 3,
    });
    at(106);
    expect(
      (
        await reviewError(players[2] as string, {
          roomId,
          roundId,
          categoryIndex: 0,
          reportedUserIds: [players[0]],
        })
      ).code,
    ).toBe('too_late');
    const s = await db.rpc<Snap>(players[0] as string, 'get_room_snapshot', { roomId });
    expect(s.round?.reviewCategoryIndex).toBe(1);
  });

  it('"Värden går vidare": all done closes it, otherwise only the host advances', async () => {
    const { players, roomId, roundId } = await validating(3, ['Bil'], { reviewTimer: 0 });
    const [host, g1] = players as [string, string];
    at(500);
    // Everyone is still connected (BJ-388: unseen players do not count as reviewers).
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [
      roomId,
      iso(500),
    ]);
    await review(g1, roomId, roundId);
    // A guest's advance is not due (game-core nextState: not_due), the snapshot is unchanged.
    expect((await tick(500, g1, roomId)).round?.reviewCategoryIndex).toBe(0);
    expect((await tick(500, host, roomId)).round?.reviewCategoryIndex).toBe(1);
    for (const p of players) await review(p, roomId, roundId, [], 1);
    expect(
      (await db.rpc<Snap>(host, 'get_room_snapshot', { roomId })).round?.reviewCategoryIndex,
    ).toBe(2);
  });

  it('wrong_state, not_member and invalid payloads', async () => {
    const { players, roomId, roundId } = await validating(3);
    const p = { roomId, roundId, categoryIndex: 0, reportedUserIds: [] };
    expect((await reviewError(await db.createUser(), p)).code).toBe('not_member');
    expect((await reviewError(players[0] as string, { ...p, roundId: randomUUID() })).code).toBe(
      'wrong_state',
    );
    expect((await reviewError(players[0] as string, { ...p, categoryIndex: 2 })).code).toBe(
      'wrong_state',
    );
    expect((await reviewError(players[0] as string, { ...p, categoryIndex: 8 })).code).toBe(
      'invalid_payload',
    );
    expect((await reviewError(players[0] as string, { ...p, reportedUserIds: ['x'] })).code).toBe(
      'invalid_payload',
    );
    expect(
      (
        await reviewError(players[0] as string, {
          ...p,
          reportedUserIds: Array(50).fill(randomUUID()),
        })
      ).code,
    ).toBe('invalid_payload');
    // A player who is not taking part in the round (late joiner) does not review.
    await db.sql('update rounds set participants = array_remove(participants, $2) where id = $1', [
      roundId,
      players[2],
    ]);
    expect((await reviewError(players[2] as string, p)).code).toBe('wrong_state');

    // Before VALIDATING.
    const early = await validating(2);
    await db.sql("update rooms set state = 'COLLECTING' where id = $1", [early.roomId]);
    // Back in COLLECTING with its answer grace still running (BJ-400: the guard reads it).
    await db.sql(
      "update rounds set state = 'COLLECTING', grace_until = bj.now() + interval '1 hour' where id = $1",
      [early.roundId],
    );
    expect(
      (
        await reviewError(early.players[0] as string, {
          ...p,
          roomId: early.roomId,
          roundId: early.roundId,
        })
      ).code,
    ).toBe('wrong_state');
  });
});

describe('only connected players count as reviewers (BJ-388)', () => {
  it('a dead app neither blocks the early close nor ties the vote', async () => {
    const { players, roomId, roundId } = await validating(3, ['Boden', 'Borås', 'Bollnäs']);
    const [a, b, dead] = players as [string, string, string];
    // The third player's app died at t = 0 (more than hostTimeoutSeconds = 90 ago at t = 100).
    at(100);
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [
      roomId,
      iso(100),
    ]);
    await db.sql('update room_players set last_seen_at = $2 where user_id = $1', [dead, iso(0)]);
    expect(await review(a, roomId, roundId, [b])).toEqual({ doneCount: 1, eligible: 2 });
    const done = await review(b, roomId, roundId, []);
    expect(done).toEqual({ doneCount: 2, eligible: 2 });
    // The screen closed early; one report of two live reviewers (b's own answer excluded)
    // invalidates b's answer: 1 report of 1 eligible.
    const rows = await db.sql<{ is_valid: boolean }>(
      'select is_valid from answers where round_id = $1 and category_index = 0 and user_id = $2',
      [roundId, b],
    );
    expect(rows).toEqual([{ is_valid: false }]);
  });
});
