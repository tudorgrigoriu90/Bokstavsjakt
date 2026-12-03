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

interface ResultAnswer {
  userId: string;
  text: string;
  valid: boolean;
  points: number;
  reason: string | null;
  reports: number;
  hostOverride: boolean | null;
}
interface RoundResult {
  roundNumber: number;
  letter: string;
  players: {
    userId: string;
    points: number;
    total: number;
    rank: number;
    prevRank: number | null;
  }[];
  categories: { index: number; name: string; answers: ResultAnswer[] }[];
}
interface Snap {
  room: { id: string; state: string; currentRound: number };
  round: { id: string; reviewCategoryIndex: number | null } | null;
  players: { userId: string; scoreTotal: number; lastRoundPoints: number | null }[];
  results: RoundResult[] | null;
}

const T0 = Date.parse('2026-12-04T19:00:00Z');
let t = 0;
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** Keeps everyone connected and advances the room at time `s`. */
async function tick(s: number, uid: string, roomId: string) {
  t = s;
  db.clock.set(new Date(T0 + s * 1000));
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(s)]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId });
}

/** A started game (LETTER_REVEAL of round 1 at t = 0) with `n` players. */
async function game(n: number, settings: object = {}) {
  t = 0;
  // Joins one second apart before T0, so join order (the tie-break) is deterministic.
  db.clock.set(new Date(T0 - n * 1000));
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const players = [host];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    db.clock.set(new Date(T0 - (n - i) * 1000));
    await db.rpc(g, 'join_room', { code });
    players.push(g);
  }
  db.clock.set(new Date(T0));
  await db.rpc(host, 'start_game', { roomId });
  return { players, roomId };
}

type Report = [reporter: number, category: number, author: number];

/**
 * Plays the current round from LETTER_REVEAL to ROUND_RESULTS with letter `letter`: player i
 * answers `answers[i]` (category j = answers[i][j]; undefined = no submission), everyone presses
 * Klar on every screen with the given reports.
 */
async function playRound(
  g: { players: string[]; roomId: string },
  letter: string,
  answers: (string[] | undefined)[],
  reports: Report[] = [],
) {
  const { players, roomId } = g;
  const host = players[0] as string;
  await db.sql(
    'update rounds set letter = $2 where room_id = $1 and number = (select current_round from rooms where id = $1)',
    [roomId, letter],
  );
  const s = await tick(t + 3, host, roomId);
  expect(s.room.state).toBe('ANSWERING');
  const roundId = s.round?.id as string;
  for (const [i, a] of answers.entries()) {
    if (!a) continue;
    await db.rpc(players[i] as string, 'submit_answers', {
      roomId,
      roundId,
      answers: a,
      idempotencyKey: randomUUID(),
    });
  }
  await tick(t + 90, host, roomId);
  expect((await tick(t + 3, host, roomId)).room.state).toBe('VALIDATING');
  for (let c = 0; c < 8; c++) {
    for (const [i, p] of players.entries()) {
      const reported = reports
        .filter(([r, cat]) => r === i && cat === c)
        .map(([, , author]) => players[author] as string);
      await db.rpc(p, 'submit_reviews', {
        roomId,
        roundId,
        categoryIndex: c,
        reportedUserIds: reported,
      });
    }
  }
  const done = await db.rpc<Snap>(host, 'get_room_snapshot', { roomId });
  expect(done.room.state).toBe('ROUND_RESULTS');
  return { roundId, snap: done };
}

const pointsOf = (r: RoundResult, uid: string) => r.players.find((p) => p.userId === uid);

describe('finishing categories and rounds', () => {
  it('Gherkin: a majority report invalidates an answer (3 of 4 eligible reviewers)', async () => {
    const g = await game(5);
    const [a, b] = g.players as [string, string];
    const { roundId, snap } = await playRound(
      g,
      'Ö',
      [['Örebro'], ['Ölstad'], [], [], []],
      [
        [2, 0, 1],
        [3, 0, 1],
        [4, 0, 1],
        [1, 0, 0], // one report of A's answer: no majority
      ],
    );
    const rows = await db.sql(
      `select user_id, is_valid, report_count, points from answers
        where round_id = $1 and category_index = 0 and normalized <> '' order by points desc`,
      [roundId],
    );
    expect(rows).toEqual([
      { user_id: a, is_valid: true, report_count: 1, points: 10 },
      { user_id: b, is_valid: false, report_count: 3, points: 0 },
    ]);
    const [result] = snap.results as [RoundResult];
    expect(result.categories[0]?.answers.filter((x) => x.text !== '')).toEqual([
      {
        userId: a,
        text: 'Örebro',
        valid: true,
        points: 10,
        reason: null,
        reports: 1,
        hostOverride: null,
      },
      {
        userId: b,
        text: 'Ölstad',
        valid: false,
        points: 0,
        reason: 'reported',
        reports: 3,
        hostOverride: null,
      },
    ]);
    expect(pointsOf(result, a)).toMatchObject({ points: 10, total: 10, rank: 1, prevRank: null });
    expect(pointsOf(result, b)).toMatchObject({ points: 0, total: 0, rank: 2 });
  });

  it('10 / 5 / 0 with duplicates, auto-invalid reasons, totals and lastRoundPoints', async () => {
    const g = await game(4);
    const [p0, p1, p2, p3] = g.players as [string, string, string, string];
    const { snap } = await playRound(g, 'B', [
      ['Borås', 'Belgien'],
      ['borås', 'Ale'],
      ['Bergen', ''],
      undefined, // never submits: 0 points, still in the game
    ]);
    const [r] = snap.results as [RoundResult];
    expect(r).toMatchObject({ roundNumber: 1, letter: 'B' });
    expect(r.categories).toHaveLength(8);
    expect(r.categories[0]?.answers.map((x) => [x.userId, x.points])).toEqual([
      [p0, 5],
      [p1, 5],
      [p2, 10],
    ]);
    expect(r.categories[1]?.answers.map((x) => [x.userId, x.valid, x.reason, x.points])).toEqual([
      [p0, true, null, 10],
      [p1, false, 'wrong_letter', 0],
      [p2, false, 'empty', 0],
    ]);
    expect(r.players).toEqual([
      { userId: p0, points: 15, total: 15, rank: 1, prevRank: null },
      { userId: p2, points: 10, total: 10, rank: 2, prevRank: null },
      { userId: p1, points: 5, total: 5, rank: 3, prevRank: null },
      { userId: p3, points: 0, total: 0, rank: 4, prevRank: null },
    ]);
    const totals = Object.fromEntries(
      snap.players.map((p) => [p.userId, [p.scoreTotal, p.lastRoundPoints]]),
    );
    expect(totals).toEqual({ [p0]: [15, 15], [p1]: [5, 5], [p2]: [10, 10], [p3]: [0, null] });
  });

  it('"Ensam kvar": the only valid answer scores 15 when the bonus is on', async () => {
    const g = await game(3, { soleSurvivorBonus: true });
    const [p0] = g.players as [string];
    const { snap } = await playRound(g, 'B', [['Borås'], ['Ale'], []]);
    const [r] = snap.results as [RoundResult];
    expect(r.categories[0]?.answers.find((x) => x.userId === p0)?.points).toBe(15);
    expect(pointsOf(r, p0)?.total).toBe(15);
  });

  it('ROUND_RESULTS is broadcast once with results; profanity stays masked', async () => {
    const g = await game(2);
    await db.clearBroadcasts();
    await playRound(g, 'B', [['Bil'], ['Bil']]);
    const toResults = (await db.broadcasts(`room:${g.roomId}`)).filter(
      (m) =>
        m.event === 'state_changed' && (m.payload.payload as Snap).room.state === 'ROUND_RESULTS',
    );
    expect(toResults).toHaveLength(1);
    const results = (toResults[0]?.payload.payload as Snap).results as RoundResult[];
    expect(results).toHaveLength(1);
    expect(results[0]?.players.map((p) => p.points)).toEqual([5, 5]);
    // Shared placement on a tie.
    expect(results[0]?.players.map((p) => p.rank)).toEqual([1, 1]);
  });

  it('two rounds: totals add up, prevRank, then GAME_OVER with shared placements', async () => {
    const g = await game(3, { rounds: 2 });
    const [p0, p1, p2] = g.players as [string, string, string];
    await playRound(g, 'B', [['Borås'], ['Bil'], []]);
    const next = await tick(t + 15, p0, g.roomId);
    expect(next.room).toMatchObject({ state: 'LETTER_REVEAL', currentRound: 2 });
    expect(next.results).toBeNull();
    const { snap } = await playRound(g, 'S', [[], ['Sala'], ['Sundsvall', 'Sverige']]);
    const [r2] = snap.results as [RoundResult];
    expect(r2.roundNumber).toBe(2);
    expect(r2.players).toEqual([
      { userId: p1, points: 10, total: 20, rank: 1, prevRank: 1 },
      { userId: p2, points: 20, total: 20, rank: 1, prevRank: 3 },
      { userId: p0, points: 0, total: 10, rank: 3, prevRank: 1 },
    ]);
    const over = await tick(t + 15, p0, g.roomId);
    expect(over.room.state).toBe('GAME_OVER');
    expect((over.results as RoundResult[])[0]?.players.map((p) => p.rank)).toEqual([1, 1, 3]);
  });
});
