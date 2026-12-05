import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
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
  room: { id: string; state: string };
  round: { id: string; reviewCategoryIndex: number | null } | null;
  results:
    | {
        categories: {
          index: number;
          answers: {
            userId: string;
            valid: boolean;
            reason: string | null;
            reports: number;
            hostOverride: boolean | null;
          }[];
        }[];
      }[]
    | null;
}
interface Review {
  groups: { key: string; outcome: { valid: boolean; reports: number } | null }[];
}

const T0 = Date.parse('2026-12-06T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

async function tick(t: number, uid: string, roomId: string) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId });
}

/** Players answer `answers[i]` in every category (letter B); the room is in VALIDATING at t = 96. */
async function validating(answers: string[], settings: object = { hostOverride: true }) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const players = [host];
  for (let i = 1; i < answers.length; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    players.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
  await tick(3, host, roomId);
  const roundId = (
    (await db.sql<{ id: string }>('select id from rounds where room_id = $1', [roomId]))[0] as {
      id: string;
    }
  ).id;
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
  expect((await tick(96, host, roomId)).room.state).toBe('VALIDATING');
  return { players, roomId, roundId };
}

describe('host_override (BJ-184, FR-043)', () => {
  it('the override beats reports, before or after the category closed; null clears it', async () => {
    const { players, roomId, roundId } = await validating(['Borås', 'Boden', 'Bil']);
    const [host, p1, p2] = players as [string, string, string];
    const override = (userId: string, valid: boolean | null, categoryIndex = 0) =>
      db.rpc(host, 'host_override', { roomId, roundId, categoryIndex, userId, valid });
    const outcomes = async () =>
      Object.fromEntries(
        (await db.rpc<Review>(p2, 'get_review', { roomId, roundId, categoryIndex: 0 })).groups.map(
          (g) => [g.key, g.outcome],
        ),
      );

    // Both others report Boden (2 of 2 → invalid by the report rule), the host approves it.
    expect(await override(p1, true)).toEqual({ ok: true });
    for (const [uid, reported] of [
      [host, [p1]],
      [p1, []],
      [p2, [p1]],
    ] as [string, string[]][]) {
      await db.rpc(uid, 'submit_reviews', {
        roomId,
        roundId,
        categoryIndex: 0,
        reportedUserIds: reported,
      });
    }
    expect(await outcomes()).toEqual({
      borås: { valid: true, reports: 0 },
      boden: { valid: true, reports: 2 },
      bil: { valid: true, reports: 0 },
    });

    // A closed category is decided again at once.
    await override(p2, false);
    expect((await outcomes())['bil']).toEqual({ valid: false, reports: 0 });
    await override(p1, null);
    expect((await outcomes())['boden']).toEqual({ valid: false, reports: 2 });
    await override(p1, true);

    // The round results show who the host approved or rejected ("Värden godkände/underkände").
    let snap: Snap | undefined;
    for (let t = 140; t < 400 && snap?.room.state !== 'ROUND_RESULTS'; t += 25) {
      snap = await tick(t, host, roomId);
    }
    expect(snap?.room.state).toBe('ROUND_RESULTS');
    const cat0 = snap?.results?.[0]?.categories[0]?.answers ?? [];
    expect(cat0.find((a) => a.userId === p1)).toMatchObject({
      valid: true,
      reason: null,
      reports: 2,
      hostOverride: true,
    });
    expect(cat0.find((a) => a.userId === p2)).toMatchObject({
      valid: false,
      reason: 'host',
      hostOverride: false,
    });
    expect(cat0.find((a) => a.userId === host)).toMatchObject({ hostOverride: null });
    // After VALIDATING it is too late.
    expect(
      (
        await failure(db, host, 'host_override', {
          roomId,
          roundId,
          categoryIndex: 0,
          userId: p1,
          valid: false,
        })
      ).code,
    ).toBe('wrong_state');
  });

  it('override_disabled without the setting; not_host for other players', async () => {
    const off = await validating(['Borås', 'Boden'], {});
    const [host, p1] = off.players as [string, string];
    const p = {
      roomId: off.roomId,
      roundId: off.roundId,
      categoryIndex: 0,
      userId: p1,
      valid: true,
    };
    expect((await failure(db, host, 'host_override', p)).code).toBe('override_disabled');

    const on = await validating(['Borås', 'Boden']);
    const [onHost, onP1] = on.players as [string, string];
    expect(
      (
        await failure(db, onP1, 'host_override', {
          roomId: on.roomId,
          roundId: on.roundId,
          categoryIndex: 0,
          userId: onHost,
          valid: true,
        })
      ).code,
    ).toBe('not_host');
    expect(
      (
        await failure(db, await db.createUser(), 'host_override', {
          roomId: on.roomId,
          roundId: on.roundId,
          categoryIndex: 0,
          userId: onP1,
          valid: true,
        })
      ).code,
    ).toBe('not_member');
  });

  it('own, empty and automatically invalid answers cannot be overridden (OQ-30, OQ-57)', async () => {
    const { players, roomId, roundId } = await validating(['Borås', 'Ale', '', 'Bil']);
    const [host, wrongLetter, empty, ok] = players as [string, string, string, string];
    const p = { roomId, roundId, categoryIndex: 0, valid: true };
    for (const userId of [host, wrongLetter, empty, randomUUID()]) {
      expect(await failure(db, host, 'host_override', { ...p, userId })).toEqual({
        code: 'invalid_payload',
        detail: { field: 'userId' },
      });
    }
    expect(await db.rpc(host, 'host_override', { ...p, userId: ok })).toEqual({ ok: true });
  });

  it('payload errors: valid is required (null allowed), category index range, round', async () => {
    const { players, roomId, roundId } = await validating(['Borås', 'Bil']);
    const [host, p1] = players as [string, string];
    const p = { roomId, roundId, categoryIndex: 0, userId: p1 };
    expect(await failure(db, host, 'host_override', p)).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'valid' },
    });
    expect(await failure(db, host, 'host_override', { ...p, valid: 'yes' })).toEqual({
      code: 'invalid_payload',
      detail: { badType: 'valid' },
    });
    expect(
      await failure(db, host, 'host_override', { ...p, valid: true, categoryIndex: 8 }),
    ).toEqual({
      code: 'invalid_payload',
      detail: { field: 'categoryIndex' },
    });
    expect(
      (await failure(db, host, 'host_override', { ...p, valid: true, roundId: randomUUID() })).code,
    ).toBe('wrong_state');
  });

  it('is wrong_state while players are still answering', async () => {
    at(0);
    const host = await db.createUser();
    const s = await db.rpc<Snap>(host, 'create_room', { settings: { hostOverride: true } });
    const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
      s.room.id,
    ])) as [{ code: string }];
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    await db.rpc(host, 'start_game', { roomId: s.room.id });
    const snap = await tick(3, host, s.room.id);
    expect(
      (
        await failure(db, host, 'host_override', {
          roomId: s.room.id,
          roundId: snap.round?.id,
          categoryIndex: 0,
          userId: g,
          valid: true,
        })
      ).code,
    ).toBe('wrong_state');
  });
});
