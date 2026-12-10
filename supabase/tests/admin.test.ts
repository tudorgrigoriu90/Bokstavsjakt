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
afterEach(() => {
  db.clock.reset();
});

const report = (uid: string, targetId: string, reason = 'chat', snapshot?: string) =>
  db.rpc(uid, 'report_player', { targetId, reason, ...(snapshot ? { snapshot } : {}) });

interface OpenReport {
  id: string;
  status: string;
  reason: string;
  snapshot: unknown;
  target_id: string;
  target_nickname: string;
  reporter_id: string;
  reporter_nickname: string;
  target_reporters_24h: number;
  target_reports_total: number;
}

const openReports = (target: string) =>
  db.asService((q) =>
    q<OpenReport>('select * from admin.open_reports where target_id = $1 order by created_at, id', [
      target,
    ]),
  );
const profile = async (uid: string) =>
  (
    await db.sql<{ banned_until: Date | null; ban_reason: string | null; m: Date | null }>(
      'select banned_until, ban_reason, chat_muted_until as m from profiles where id = $1',
      [uid],
    )
  )[0];

describe('admin schema (BJ-234): service role only', () => {
  it('anon and authenticated cannot read the views or call the functions', async () => {
    const uid = await db.createUser();
    const statements = [
      'select * from admin.open_reports',
      'select * from admin.user_history',
      `select admin.ban_user('${uid}', now(), 'x')`,
      `select admin.resolve_report(gen_random_uuid(), 'dismissed')`,
      'select * from admin.actions',
    ];
    for (const sql of statements) {
      await expect(db.asUser(uid, (q) => q(sql))).rejects.toThrow(/permission denied/);
      await expect(db.asAnon((q) => q(sql))).rejects.toThrow(/permission denied/);
    }
  });

  it('service_role reads the views', async () => {
    await expect(
      db.asService((q) => q('select * from admin.user_history limit 1')),
    ).resolves.toBeTruthy();
  });
});

describe('admin.open_reports', () => {
  it('lists open and pending reports with nicknames and counts; closed ones disappear', async () => {
    const target = await db.createUser({ nickname: 'Troll' });
    const a = await db.createUser({ nickname: 'Anna' });
    const b = await db.createUser({ nickname: 'Bo' });
    db.clock.set('2026-12-01T10:00:00Z');
    await report(a, target, 'chat', 'elak text');
    db.clock.set('2026-12-01T10:01:00Z');
    await report(b, target, 'nickname');
    const rows = await openReports(target);
    expect(rows).toMatchObject([
      {
        status: 'open',
        reason: 'chat',
        snapshot: 'elak text',
        target_nickname: 'Troll',
        reporter_id: a,
        reporter_nickname: 'Anna',
        target_reporters_24h: 2,
        target_reports_total: 2,
      },
      { reason: 'nickname', reporter_nickname: 'Bo' },
    ]);
    await db.asService((q) => q(`select admin.resolve_report($1, 'dismissed')`, [rows[0]?.id]));
    expect((await openReports(target)).map((r) => r.reporter_id)).toEqual([b]);
  });
});

describe('admin.ban_user', () => {
  it('bans until a time with a reason, logs it; create/join answer banned; unban works', async () => {
    const host = await db.createUser();
    const user = await db.createUser();
    const snap = await db.rpc<{ room: { code: string } }>(host, 'create_room', { settings: {} });
    db.clock.set('2026-12-01T10:00:00Z');
    const r = await db.asService((q) =>
      q<{ r: unknown }>(
        `select admin.ban_user($1, '2026-12-08T10:00:00Z', 'offensive nickname') as r`,
        [user],
      ),
    );
    expect(r[0]?.r).toEqual({ userId: user, bannedUntil: '2026-12-08T10:00:00.000Z' });
    expect(await profile(user)).toMatchObject({
      banned_until: new Date('2026-12-08T10:00:00Z'),
      ban_reason: 'offensive nickname',
    });
    expect((await failure(db, user, 'create_room', { settings: {} })).code).toBe('banned');
    expect((await failure(db, user, 'join_room', { code: snap.room.code })).code).toBe('banned');

    // The ban ends by itself.
    db.clock.set('2026-12-08T10:00:00Z');
    await expect(db.rpc(user, 'join_room', { code: snap.room.code })).resolves.toBeTruthy();

    // Permanent ban, then an accepted appeal.
    await db.sql(`select admin.ban_user($1, 'infinity', 'threats')`, [user]);
    expect((await failure(db, user, 'create_room', { settings: {} })).code).toBe('banned');
    // Unban at the test clock, not the wall clock: now() drifts past the frozen clock (BJ-352).
    await db.sql(`select admin.ban_user($1, '2026-12-08T10:00:00Z', 'appeal accepted')`, [user]);
    await expect(db.rpc(user, 'create_room', { settings: {} })).resolves.toBeTruthy();

    const log = await db.sql<{ action: string; until: Date | null; reason: string }>(
      'select action, until, reason from admin.actions where user_id = $1 order by id',
      [user],
    );
    expect(log.map((l) => [l.action, l.reason])).toEqual([
      ['ban', 'offensive nickname'],
      ['ban', 'threats'],
      ['unban', 'appeal accepted'],
    ]);
    const [history] = await db.asService((q) =>
      q<{ actions: { action: string }[]; banned_until: unknown }>(
        'select actions, banned_until from admin.user_history where user_id = $1',
        [user],
      ),
    );
    expect(history?.actions.map((a) => a.action)).toEqual(['ban', 'ban', 'unban']);
  });

  it('rejects an unknown user, a missing time or an empty reason', async () => {
    const user = await db.createUser();
    for (const [uid, until, reason] of [
      ['00000000-0000-4000-8000-000000000000', 'infinity', 'x'],
      [user, null, 'x'],
      [user, 'infinity', ' '],
    ]) {
      await expect(
        db.sql('select admin.ban_user($1, $2, $3)', [uid, until, reason]),
      ).rejects.toThrow(/invalid_payload/);
    }
  });
});

describe('admin.resolve_report', () => {
  it('closes a report with a time; can lift an auto-mute and logs that', async () => {
    const target = await db.createUser();
    const reporters = await Promise.all([1, 2, 3].map(() => db.createUser()));
    db.clock.set('2026-12-01T10:00:00Z');
    const roomId = await meet(db, target, ...reporters);
    for (const r of reporters) {
      await db.rpc(r, 'report_player', { targetId: target, roomId, reason: 'chat' });
    }
    expect((await profile(target))?.m).toEqual(new Date('2026-12-02T10:00:00Z'));
    const ids = (await openReports(target)).map((r) => r.id);
    expect(ids).toHaveLength(3);

    db.clock.set('2026-12-01T12:00:00Z');
    await db.sql(`select admin.resolve_report($1, 'resolved')`, [ids[0]]);
    expect((await profile(target))?.m).not.toBeNull();
    await db.sql(`select admin.resolve_report($1, 'dismissed', true)`, [ids[1]]);
    expect((await profile(target))?.m).toBeNull();
    expect(
      await db.sql(
        'select status, resolved_at from moderation_reports where id = any($1) order by status',
        [ids.slice(0, 2)],
      ),
    ).toEqual([
      { status: 'dismissed', resolved_at: new Date('2026-12-01T12:00:00Z') },
      { status: 'resolved', resolved_at: new Date('2026-12-01T12:00:00Z') },
    ]);
    expect(
      await db.sql<{ action: string }>('select action from admin.actions where user_id = $1', [
        target,
      ]),
    ).toEqual([{ action: 'unmute' }]);
  });

  it('rejects an unknown report or status', async () => {
    const target = await db.createUser();
    const a = await db.createUser();
    await report(a, target);
    const [row] = await openReports(target);
    await expect(
      db.sql(`select admin.resolve_report(gen_random_uuid(), 'resolved')`),
    ).rejects.toThrow(/invalid_payload/);
    await expect(db.sql(`select admin.resolve_report($1, 'open')`, [row?.id])).rejects.toThrow(
      /invalid_payload/,
    );
  });
});
