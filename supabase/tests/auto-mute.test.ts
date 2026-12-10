import { meet } from './helpers/meet';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  db.clock.reset();
});

const T0 = Date.parse('2026-12-01T10:00:00Z');
const at = (seconds: number) => db.clock.set(new Date(T0 + seconds * 1000));

/** Reports from someone the target shared a room with (BJ-389). */
const report = async (uid: string, targetId: string) =>
  db.rpc(uid, 'report_player', { targetId, roomId: await meet(db, targetId, uid), reason: 'chat' });
const mutedUntil = async (uid: string) =>
  (
    await db.sql<{ m: Date | null }>('select chat_muted_until as m from profiles where id = $1', [
      uid,
    ])
  )[0]?.m ?? null;
const statuses = async (target: string) =>
  (
    await db.sql<{ status: string }>(
      'select status from moderation_reports where target_id = $1 order by created_at, id',
      [target],
    )
  ).map((r) => r.status);

type Seven = [string, string, string, string, string, string, string];
/** Seven fresh users (tests destructure as many as they need). */
const users = async (_n: number): Promise<Seven> => {
  const u = await Promise.all(Array.from({ length: 7 }, () => db.createUser()));
  return u as Seven;
};

describe('auto chat-mute (BJ-233, FR-093)', () => {
  it('3 distinct reporters within 24 h mute for 24 h and flag the reports', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    await report(a, target);
    at(3600);
    await report(b, target);
    expect(await mutedUntil(target)).toBeNull();
    at(24 * 3600 - 1);
    await report(c, target);
    expect(await mutedUntil(target)).toEqual(new Date(T0 + (48 * 3600 - 1) * 1000));
    expect(await statuses(target)).toEqual(['pending_review', 'pending_review', 'pending_review']);
  });

  it('the 24 h window is sliding: a report 24 h old no longer counts', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    await report(a, target);
    at(3600);
    await report(b, target);
    at(24 * 3600);
    await report(c, target);
    expect(await mutedUntil(target)).toBeNull();
    expect(await statuses(target)).toEqual(['open', 'open', 'open']);
  });

  it('3 reports from one reporter, or 2 distinct reporters, do not mute', async () => {
    const [target, a, b] = await users(3);
    at(0);
    for (let i = 0; i < 3; i++) await report(a, target);
    expect(await mutedUntil(target)).toBeNull();
    await report(b, target);
    await report(b, target);
    expect(await mutedUntil(target)).toBeNull();
    expect(new Set(await statuses(target))).toEqual(new Set(['open']));
  });

  it('dismissed reports do not count', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    await report(a, target);
    await db.sql(`update moderation_reports set status = 'dismissed' where target_id = $1`, [
      target,
    ]);
    await report(b, target);
    await report(c, target);
    expect(await mutedUntil(target)).toBeNull();
  });

  it('a running mute is not extended by more reports; later reports are flagged too', async () => {
    const [target, a, b, c, d] = await users(5);
    at(0);
    await report(a, target);
    await report(b, target);
    await report(c, target);
    at(3600);
    await report(d, target);
    expect(await mutedUntil(target)).toEqual(new Date(T0 + 24 * 3600 * 1000));
    expect(await statuses(target)).toEqual(Array(4).fill('pending_review'));
  });

  it('after the mute has run out, a new wave mutes again', async () => {
    const [target, a, b, c, d, e, f] = await users(7);
    at(0);
    for (const u of [a, b, c]) await report(u, target);
    at(2 * 24 * 3600);
    for (const u of [d, e, f]) await report(u, target);
    expect(await mutedUntil(target)).toEqual(new Date(T0 + 3 * 24 * 3600 * 1000));
  });

  it('does not shorten a longer mute set by an admin', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    await db.sql(`update profiles set chat_muted_until = '2026-12-31T00:00:00Z' where id = $1`, [
      target,
    ]);
    for (const u of [a, b, c]) await report(u, target);
    expect(await mutedUntil(target)).toEqual(new Date('2026-12-31T00:00:00Z'));
  });
});

describe('only reports from players who shared a room count (BJ-389)', () => {
  it('three accounts that never met the target cannot mute them', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    for (const u of [a, b, c])
      await db.rpc(u, 'report_player', { targetId: target, reason: 'chat' });
    expect(await mutedUntil(target)).toBeNull();
    expect(await statuses(target)).toEqual(['open', 'open', 'open']);
  });

  it('a room the reporter and target did not share is refused', async () => {
    const [target, a, b] = await users(3);
    at(0);
    const theirs = await meet(db, b, target);
    expect(
      (await db.rpcError(a, 'report_player', { targetId: target, roomId: theirs, reason: 'chat' }))
        .code,
    ).toBe('invalid_payload');
  });

  it('a shared room older than 7 days no longer counts', async () => {
    const [target, a, b, c] = await users(4);
    at(0);
    const old = await meet(db, target, a, b, c);
    await db.sql('update room_players set left_at = bj.now() where room_id = $1', [old]);
    at(8 * 24 * 3600);
    expect(
      (await db.rpcError(a, 'report_player', { targetId: target, roomId: old, reason: 'chat' }))
        .code,
    ).toBe('invalid_payload');
    for (const u of [a, b, c])
      await db.rpc(u, 'report_player', { targetId: target, reason: 'chat' });
    expect(await mutedUntil(target)).toBeNull();
  });
});
