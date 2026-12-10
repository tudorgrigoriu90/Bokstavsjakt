import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.sql(
    `insert into dictionary_entries (lang, dict, normalized)
     select 'sv', dict, w from (select distinct dict from category_library
       where lang = 'sv' and dict is not null and pack_id is null and season_id is null) d,
       unnest(array['bxa', 'bxb', 'bxc']) w
     on conflict do nothing`,
  );
});
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  db.clock.reset();
});

type Export = Record<string, unknown> & {
  profile: Record<string, unknown>;
  stats: Record<string, unknown>;
  categorySets: { name: string }[];
  entitlements: { productId: string; active: boolean }[];
  blocks: { userId: string; kind: string }[];
  reportsAuthored: { targetId: string; reason: string; snapshot: string | null }[];
  dailyAnswers: { date: string; answers: { text: string }[] }[];
  coPlayers: { userId: string }[];
  entitlementLog: Record<string, unknown>[];
  activeMonths: string[];
};

describe('export_my_data (BJ-252, FR-112)', () => {
  it('contains every item stored about the caller', async () => {
    const me = await db.createUser({ nickname: 'Exportör' });
    const other = await db.createUser();
    await db.grant(me, 'pro', 'pack_jul');
    await db.rpc(me, 'update_profile', { settings: { sound: false, reminderTime: '18:30' } });
    await db.rpc(me, 'save_category_set', {
      name: 'Min mix',
      categories: [
        { id: 'klassiker.stad', name: 'x', custom: false, dict: null },
        { id: 'klassiker.land', name: 'x', custom: false, dict: null },
        { id: null, name: 'Saker i köket', custom: true, dict: null },
      ],
    });
    await db.rpc(me, 'set_block', { userId: other, kind: 'mute' });
    await db.rpc(me, 'report_player', { targetId: other, reason: 'chat', snapshot: 'elakt' });
    await db.rpc(other, 'report_player', { targetId: me, reason: 'nickname' });
    await db.sql(
      `insert into co_players (user_id, co_player_id, last_played_at) values ($1, $2, now())`,
      [me, other],
    );
    await db.sql(
      `insert into player_stats (user_id, games_played, wins, rounds_played, total_points, best_round, letter_counts)
       values ($1, 3, 1, 9, 90, 25, '{"K": 4}')`,
      [me],
    );
    await db.sql(
      `insert into entitlement_log (user_id, product_id, event_id, event_type, active, payload)
       values ($1, 'pro', 'ev-1', 'INITIAL_PURCHASE', true, '{"store": "PLAY_STORE"}')`,
      [me],
    );
    await db.sql(`insert into usage_active_users (month, user_id) values ('2026-11-01', $1)`, [me]);
    db.clock.set('2026-11-20T12:00:00Z');
    const { date } = await db.rpc<{ date: string }>(me, 'get_daily', { start: true });
    await db.rpc(me, 'submit_daily', { date, answers: ['bxa'], idempotencyKey: randomUUID() });

    const x = await db.rpc<Export>(me, 'export_my_data', {});
    expect(x.profile).toMatchObject({
      userId: me,
      nickname: 'Exportör',
      settings: { sound: false, reminderTime: '18:30' },
      chatMutedUntil: null,
      bannedUntil: null,
    });
    expect(x.stats).toMatchObject({ gamesPlayed: 3, wins: 1, bestRound: 25, dailyStreak: 1 });
    expect(x.categorySets.map((s) => s.name)).toEqual(['Min mix']);
    expect(x.entitlements.map((e) => e.productId).sort()).toEqual(['pack_jul', 'pro']);
    expect(x.blocks).toEqual([{ userId: other, kind: 'mute', createdAt: expect.any(String) }]);
    expect(x.reportsAuthored).toEqual([
      expect.objectContaining({ targetId: other, reason: 'chat', snapshot: 'elakt' }),
    ]);
    // Reports about me are not disclosed (they would reveal the reporter).
    expect(JSON.stringify(x)).not.toContain('"nickname","');
    expect(x.dailyAnswers).toEqual([
      expect.objectContaining({ date, answers: [{ text: 'bxa', valid: true }] }),
    ]);
    expect(x.coPlayers).toEqual([{ userId: other, lastPlayedAt: expect.any(String) }]);
    // BJ-317: the purchase history and the months the player was counted as active.
    // db.grant writes the entitlements directly, which the log records as "direct" changes.
    expect(x.entitlementLog.map((e) => [e['productId'], e['eventType']])).toEqual([
      ['pro', 'direct'],
      ['pack_jul', 'direct'],
      ['pro', 'INITIAL_PURCHASE'],
    ]);
    expect(x.entitlementLog[2]).toEqual({
      productId: 'pro',
      eventType: 'INITIAL_PURCHASE',
      active: true,
      expiresAt: null,
      createdAt: expect.any(String),
    });
    expect(x.activeMonths).toEqual(['2026-11']);
    expect(typeof x['exportedAt']).toBe('string');
    expect(JSON.stringify(x)).not.toContain(`"reporterId"`);
  });

  it('daily answers older than 7 days are not exported', async () => {
    const me = await db.createUser();
    db.clock.set('2026-11-01T12:00:00Z');
    const { date } = await db.rpc<{ date: string }>(me, 'get_daily', { start: true });
    await db.rpc(me, 'submit_daily', { date, answers: ['bxa'], idempotencyKey: randomUUID() });
    db.clock.set('2026-11-08T12:00:00Z');
    expect((await db.rpc<Export>(me, 'export_my_data', {})).dailyAnswers).toHaveLength(1);
    db.clock.set('2026-11-09T12:00:00Z');
    expect((await db.rpc<Export>(me, 'export_my_data', {})).dailyAnswers).toEqual([]);
  });

  it('a new user gets empty lists; unknown keys are rejected', async () => {
    const me = await db.createUser();
    const x = await db.rpc<Export>(me, 'export_my_data', {});
    for (const k of [
      'categorySets',
      'entitlements',
      'blocks',
      'reportsAuthored',
      'dailyAnswers',
      'coPlayers',
      'entitlementLog',
      'activeMonths',
    ]) {
      expect(x[k]).toEqual([]);
    }
    expect(await failure(db, me, 'export_my_data', { all: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'all' },
    });
  });
});
