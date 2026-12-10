import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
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

interface Report {
  reporter_id: string;
  target_id: string;
  room_id: string | null;
  reason: string;
  snapshot: unknown;
  status: string;
  created_at: Date;
}

const report = (uid: string, p: Record<string, unknown>) => db.rpc(uid, 'report_player', p);
const reportsAbout = (target: string) =>
  db.sql<Report>(
    `select reporter_id, target_id, room_id, reason, snapshot, status, created_at
       from moderation_reports where target_id = $1 order by created_at, id`,
    [target],
  );

describe('report_player (BJ-231)', () => {
  it('stores reason, snapshot, room, time, reporter and target', async () => {
    const me = await db.createUser();
    const target = await db.createUser();
    db.clock.set('2026-12-02T18:30:00Z');
    const roomId = await meet(db, target, me);
    expect(
      await report(me, { targetId: target, roomId, reason: 'chat', snapshot: 'du är dum' }),
    ).toEqual({ ok: true });
    db.clock.reset();
    expect(await reportsAbout(target)).toEqual([
      {
        reporter_id: me,
        target_id: target,
        room_id: roomId,
        reason: 'chat',
        snapshot: 'du är dum',
        status: 'open',
        created_at: new Date('2026-12-02T18:30:00Z'),
      },
    ]);
  });

  it('room and snapshot are optional', async () => {
    const me = await db.createUser();
    const target = await db.createUser();
    for (const reason of ['nickname', 'chat', 'answers', 'behaviour', 'other']) {
      await report(me, { targetId: target, reason });
    }
    const rows = await reportsAbout(target);
    expect(rows.map((r) => r.reason).sort()).toEqual([
      'answers',
      'behaviour',
      'chat',
      'nickname',
      'other',
    ]);
    expect(rows.every((r) => r.room_id === null && r.snapshot === null)).toBe(true);
  });

  it('a snapshot of exactly 2000 characters is fine; 2001 is invalid_payload', async () => {
    const me = await db.createUser();
    const target = await db.createUser();
    await report(me, { targetId: target, reason: 'chat', snapshot: 'å'.repeat(2000) });
    expect(
      await failure(db, me, 'report_player', {
        targetId: target,
        reason: 'chat',
        snapshot: 'å'.repeat(2001),
      }),
    ).toEqual({ code: 'invalid_payload', detail: { field: 'snapshot' } });
  });

  it('the 21st report within 24 h is rate_limited; the window slides', async () => {
    const me = await db.createUser();
    const targets = await Promise.all(Array.from({ length: 3 }, () => db.createUser()));
    db.clock.set('2026-12-01T08:00:00Z');
    for (let i = 0; i < 20; i++) {
      await report(me, { targetId: targets[i % 3], reason: 'other' });
    }
    db.clock.set('2026-12-02T07:59:59Z');
    expect(
      await failure(db, me, 'report_player', { targetId: targets[0], reason: 'other' }),
    ).toEqual({ code: 'rate_limited', detail: { action: 'report' } });
    db.clock.set('2026-12-02T08:00:00Z');
    await expect(report(me, { targetId: targets[0], reason: 'other' })).resolves.toEqual({
      ok: true,
    });
    db.clock.reset();
  });

  it.each([
    [{ reason: 'chat' }, { missingKey: 'targetId' }],
    [{ targetId: 'self', reason: 'chat' }, { field: 'targetId' }],
    [{ targetId: 'ghost', reason: 'chat' }, { field: 'targetId' }],
    [{ targetId: 'other' }, { missingKey: 'reason' }],
    [{ targetId: 'other', reason: 'spam' }, { field: 'reason' }],
    [{ targetId: 'other', reason: 'chat', roomId: 'x' }, { badType: 'roomId' }],
    [{ targetId: 'other', reason: 'chat', snapshot: 5 }, { badType: 'snapshot' }],
    [{ targetId: 'other', reason: 'chat', why: 'x' }, { unknownKey: 'why' }],
  ])('invalid %j → invalid_payload %j', async (p: Record<string, unknown>, detail) => {
    const me = await db.createUser();
    const other = await db.createUser();
    const ids: Record<string, string> = { self: me, other, ghost: randomUUID() };
    const target = typeof p.targetId === 'string' ? ids[p.targetId] : undefined;
    const payload = { ...p, ...(target ? { targetId: target } : {}) };
    expect(await failure(db, me, 'report_player', payload)).toEqual({
      code: 'invalid_payload',
      detail,
    });
    expect(await reportsAbout(other)).toEqual([]);
  });

  it('clients cannot read or write reports directly', async () => {
    const me = await db.createUser();
    const target = await db.createUser();
    await report(me, { targetId: target, reason: 'other' });
    await expect(db.asUser(me, (q) => q('select * from moderation_reports'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      db.asUser(me, (q) =>
        q(
          `insert into moderation_reports (reporter_id, target_id, reason) values ($1, $2, 'other')`,
          [me, target],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asAnon((q) => q(`select public.report_player('{}'::jsonb)`))).rejects.toThrow(
      /permission denied/,
    );
  });
});
