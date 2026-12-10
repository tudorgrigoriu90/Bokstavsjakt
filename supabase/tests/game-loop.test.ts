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
  room: {
    id: string;
    state: string;
    stateVersion: number;
    deadlineAt: string | null;
    currentRound: number;
  };
  round: {
    id: string;
    number: number;
    letter: string;
    startedAt: string | null;
    deadlineAt: string | null;
    graceUntil: string | null;
    stoppedBy: string | null;
    reviewCategoryIndex: number | null;
    reviewDeadlineAt: string | null;
    categories: unknown[];
  } | null;
  players: { userId: string; scoreTotal: number }[];
}

const T0 = Date.parse('2026-12-02T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A lobby (created at T0) with `n` players in total; returns host, guests, roomId. */
async function lobby(settings: object = {}, n = 3) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings });
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    s.room.id,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  return { host, guests, roomId: s.room.id };
}

const version = async (roomId: string) =>
  (await db.sql<{ v: number }>('select state_version as v from rooms where id = $1', [roomId]))[0]
    ?.v;
/** As the app does: with the version it shows (host powers need it, BJ-400). */
const advance = async (uid: string, roomId: string, extra: object = {}) =>
  db.rpc<Snap>(uid, 'advance_room', { roomId, expectedVersion: await version(roomId), ...extra });

/** Keeps everyone connected (so presence checks never interfere) and advances at time t. */
async function advanceAt(t: number, uid: string, roomId: string) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  return advance(uid, roomId);
}

describe('start_game', () => {
  it('host only, LOBBY only, ≥ 2 players', async () => {
    const { host, guests, roomId } = await lobby({}, 2);
    expect((await db.rpcError(guests[0] as string, 'start_game', { roomId })).code).toBe(
      'not_host',
    );
    const solo = await lobby({}, 1);
    expect((await db.rpcError(solo.host, 'start_game', { roomId: solo.roomId })).code).toBe(
      'not_enough_players',
    );
    await db.rpc(host, 'start_game', { roomId });
    expect((await db.rpcError(host, 'start_game', { roomId })).code).toBe('wrong_state');
    expect((await db.rpcError(await db.createUser(), 'start_game', { roomId })).code).toBe(
      'not_member',
    );
    expect((await db.rpcError(host, 'start_game', { roomId, x: 1 })).code).toBe('invalid_payload');
  });

  it('LETTER_REVEAL for 3 s with a letter from the pool, stateVersion + 1, one broadcast', async () => {
    const { host, roomId } = await lobby({ letters: ['Å', 'Ä', 'Ö'] });
    await db.sql('update room_players set score_total = 99 where room_id = $1', [roomId]);
    const before = (await db.rpc<Snap>(host, 'get_room_snapshot', { roomId })).room.stateVersion;
    await db.clearBroadcasts();
    at(10);
    const s = await db.rpc<Snap>(host, 'start_game', { roomId });
    expect(s.room).toMatchObject({
      state: 'LETTER_REVEAL',
      stateVersion: before + 1,
      currentRound: 1,
      deadlineAt: iso(13),
    });
    expect(['Å', 'Ä', 'Ö']).toContain(s.round?.letter);
    expect(s.round).toMatchObject({ number: 1, startedAt: null, deadlineAt: null });
    expect(s.round?.categories).toHaveLength(8);
    expect(s.players.every((p) => p.scoreTotal === 0)).toBe(true);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.stateVersion])).toEqual([
      ['state_changed', before + 1],
    ]);
  });

  it('a stale expectedVersion does not start', async () => {
    const { host, roomId } = await lobby();
    expect(
      (await db.rpc<Snap>(host, 'start_game', { roomId, expectedVersion: 1 })).room.state,
    ).toBe('LOBBY');
  });
});

describe('advance_room', () => {
  it('drives LETTER_REVEAL → ANSWERING → COLLECTING → VALIDATING on the server clock', async () => {
    const { host, guests, roomId } = await lobby({ timePreset: 'snabb' });
    const g = guests[0] as string;
    at(0);
    await db.rpc(host, 'start_game', { roomId });
    await db.clearBroadcasts();

    // Too early: the snapshot comes back unchanged and nothing is broadcast.
    const early = await advanceAt(2.9, g, roomId);
    expect(early.room.state).toBe('LETTER_REVEAL');
    expect(await db.broadcasts()).toEqual([]);

    const answering = await advanceAt(3, g, roomId);
    expect(answering.room.state).toBe('ANSWERING');
    expect(answering.round).toMatchObject({ startedAt: iso(3), deadlineAt: iso(63) });
    expect(answering.room.deadlineAt).toBe(iso(63));

    expect((await advanceAt(62.9, g, roomId)).room.state).toBe('ANSWERING');
    await db.clearBroadcasts();
    const collecting = await advanceAt(63, g, roomId);
    expect(collecting.room.state).toBe('COLLECTING');
    expect(collecting.round).toMatchObject({
      deadlineAt: iso(63),
      graceUntil: iso(66),
      stoppedBy: null,
    });
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual(['state_changed', 'stop_pressed']);
    expect(msgs[1]?.payload.payload).toEqual({ userId: null, nickname: null, graceUntil: iso(66) });

    expect((await advanceAt(65.9, g, roomId)).room.state).toBe('COLLECTING');
    const validating = await advanceAt(66, g, roomId);
    expect(validating.room.state).toBe('VALIDATING');
    expect(validating.round).toMatchObject({ reviewCategoryIndex: 0, reviewDeadlineAt: iso(86) });
  });

  it('time presets: normal 90 s, lugn 120 s, mycket_lugn 180 s', async () => {
    for (const [preset, seconds] of [
      ['normal', 90],
      ['lugn', 120],
      ['mycket_lugn', 180],
    ] as const) {
      const { host, roomId } = await lobby({ timePreset: preset });
      await db.rpc(host, 'start_game', { roomId });
      const s = await advanceAt(3, host, roomId);
      expect(s.round?.deadlineAt).toBe(iso(3 + seconds));
    }
  });

  it('concurrent calls make exactly one transition and one version increment', async () => {
    const { host, guests, roomId } = await lobby();
    await db.rpc(host, 'start_game', { roomId });
    const v = (await db.rpc<Snap>(host, 'get_room_snapshot', { roomId })).room.stateVersion;
    at(5);
    await db.clearBroadcasts();
    const results = await Promise.all(
      [host, ...guests, host, ...guests].map((u) => advance(u, roomId)),
    );
    expect(new Set(results.map((r) => r.room.state))).toEqual(new Set(['ANSWERING']));
    expect((await db.rpc<Snap>(host, 'get_room_snapshot', { roomId })).room.stateVersion).toBe(
      v + 1,
    );
    expect(await db.broadcasts(`room:${roomId}`)).toHaveLength(1);
  });

  it('review: next category when all eligible reviewers are done or the timer ends', async () => {
    const { host, guests, roomId } = await lobby({ reviewTimer: 10, timePreset: 'snabb' });
    await db.rpc(host, 'start_game', { roomId });
    await advanceAt(3, host, roomId);
    await advanceAt(63, host, roomId);
    const v = await advanceAt(66, host, roomId);
    expect(v.round?.reviewCategoryIndex).toBe(0);
    // Everyone done with category 0 at 70 s → category 1 right away.
    await db.sql(
      `insert into review_done (round_id, category_index, user_id) select $1, 0, unnest($2::uuid[])`,
      [v.round?.id, [host, ...guests]],
    );
    expect((await advanceAt(70, guests[0] as string, roomId)).round).toMatchObject({
      reviewCategoryIndex: 1,
      reviewDeadlineAt: iso(80),
    });
    // Not all done: wait for the timer.
    expect((await advanceAt(79.9, host, roomId)).round?.reviewCategoryIndex).toBe(1);
    expect((await advanceAt(80, host, roomId)).round?.reviewCategoryIndex).toBe(2);
  });

  it('"Värden går vidare" (reviewTimer 0): only the host moves on, one screen per call', async () => {
    const { host, guests, roomId } = await lobby({ reviewTimer: 0, timePreset: 'snabb' });
    await db.rpc(host, 'start_game', { roomId });
    await advanceAt(3, host, roomId);
    await advanceAt(63, host, roomId);
    const v = await advanceAt(66, host, roomId);
    expect(v.round).toMatchObject({ reviewCategoryIndex: 0, reviewDeadlineAt: null });
    expect((await advanceAt(500, guests[0] as string, roomId)).round?.reviewCategoryIndex).toBe(0);
    expect((await advanceAt(501, host, roomId)).round?.reviewCategoryIndex).toBe(1);
  });

  it('after the last category: ROUND_RESULTS for 15 s (host may skip), then the next round or GAME_OVER', async () => {
    const { host, guests, roomId } = await lobby({
      reviewTimer: 0,
      timePreset: 'snabb',
      rounds: 2,
      categories: [
        { id: 'klassiker.stad', name: 'Stad', custom: false, dict: null },
        { id: 'klassiker.land', name: 'Land', custom: false, dict: null },
        { id: 'klassiker.djur', name: 'Djur', custom: false, dict: null },
      ],
    });
    const g = guests[0] as string;
    await db.rpc(host, 'start_game', { roomId });
    await advanceAt(3, host, roomId);
    await advanceAt(63, host, roomId);
    await advanceAt(66, host, roomId);
    await advanceAt(67, host, roomId);
    await advanceAt(68, host, roomId);
    const results = await advanceAt(69, host, roomId);
    expect(results.room).toMatchObject({ state: 'ROUND_RESULTS', deadlineAt: iso(84) });
    expect((await advanceAt(83.9, g, roomId)).room.state).toBe('ROUND_RESULTS');
    const round2 = await advanceAt(84, g, roomId);
    expect(round2.room).toMatchObject({
      state: 'LETTER_REVEAL',
      currentRound: 2,
      deadlineAt: iso(87),
    });
    expect(round2.round?.number).toBe(2);
    await advanceAt(87, host, roomId);
    await advanceAt(147, host, roomId);
    await advanceAt(150, host, roomId);
    for (const t of [151, 152, 153]) await advanceAt(t, host, roomId);
    // The host skips the results screen of the last round.
    const over = await advanceAt(154, host, roomId);
    expect(over.room).toMatchObject({ state: 'GAME_OVER', deadlineAt: null });
    const [row] = await db.sql<{ ended: boolean }>(
      'select game_ended_at is not null as ended from rooms where id = $1',
      [roomId],
    );
    expect(row?.ended).toBe(true);
    expect((await advanceAt(10_000, g, roomId)).room.state).toBe('GAME_OVER');
  });

  it('letters are not repeated until the pool is exhausted', async () => {
    const { host, roomId } = await lobby({
      reviewTimer: 0,
      timePreset: 'snabb',
      rounds: 4,
      letters: ['A', 'B', 'C'],
      categories: [
        { id: 'klassiker.stad', name: 'Stad', custom: false, dict: null },
        { id: 'klassiker.land', name: 'Land', custom: false, dict: null },
        { id: 'klassiker.djur', name: 'Djur', custom: false, dict: null },
      ],
    });
    const letters: string[] = [];
    let s = await db.rpc<Snap>(host, 'start_game', { roomId });
    let t = 0;
    while (s.room.state !== 'GAME_OVER') {
      if (s.room.state === 'LETTER_REVEAL') letters.push(s.round?.letter as string);
      t += 200;
      s = await advanceAt(t, host, roomId);
    }
    expect([...letters.slice(0, 3)].sort()).toEqual(['A', 'B', 'C']);
    expect(letters).toHaveLength(4);
  });

  it('non-members → not_member; a stale expectedVersion changes nothing', async () => {
    const { host, roomId } = await lobby();
    await db.rpc(host, 'start_game', { roomId });
    expect((await db.rpcError(await db.createUser(), 'advance_room', { roomId })).code).toBe(
      'not_member',
    );
    at(5);
    expect((await advance(host, roomId, { expectedVersion: 1 })).room.state).toBe('LETTER_REVEAL');
    expect((await db.rpcError(host, 'advance_room', { roomId, expectedVersion: 'x' })).code).toBe(
      'invalid_payload',
    );
  });

  it('in LOBBY, advance_room is a harmless no-op', async () => {
    const { host, roomId } = await lobby();
    expect((await advance(host, roomId)).room.state).toBe('LOBBY');
  });
});

describe('bj.draw_letter', () => {
  it('is uniform over the unused letters and starts over when the pool is exhausted', async () => {
    const [r] = await db.sql<{ counts: Record<string, number> }>(
      `select jsonb_object_agg(l, n) as counts from (
         select bj.draw_letter(array['A','B','C'], '{}') ->> 'letter' as l, count(*) as n
           from generate_series(1, 600) group by 1) s`,
    );
    for (const l of ['A', 'B', 'C']) {
      expect(r?.counts[l]).toBeGreaterThan(140);
      expect(r?.counts[l]).toBeLessThan(260);
    }
    expect(await db.sql(`select bj.draw_letter(array['A','B'], array['A']) as d`)).toEqual([
      { d: { letter: 'B', used: ['A', 'B'] } },
    ]);
    const [exhausted] = await db.sql<{ d: { used: string[] } }>(
      `select bj.draw_letter(array['A','B'], array['A','B','X']) as d`,
    );
    expect(exhausted?.d.used).toHaveLength(1);
  });
});
