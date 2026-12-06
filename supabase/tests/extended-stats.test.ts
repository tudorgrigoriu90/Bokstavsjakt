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

interface Extended {
  categories: { categoryId: string; name: string; rounds: number; valid: number; rate: number }[];
  rarestAnswers: {
    text: string;
    categoryId: string;
    category: string;
    letter: string;
    seenCount: number;
  }[];
  headToHead: {
    userId: string;
    nickname: string;
    avatar: string;
    games: number;
    wins: number;
    losses: number;
    draws: number;
  }[];
}

const STAD = { id: 'klassiker.stad', name: 'Stad', custom: false, dict: null };
const LAND = { id: 'klassiker.land', name: 'Land', custom: false, dict: null };
const EGEN = { id: null, name: 'Saker i köket', custom: true, dict: null };

/** An answer: [category index, display text, valid]. */
type Answer = [number, string, boolean | null];

interface Round {
  letter: string;
  /** Answers per player id; a player missing from the map did not take part in the round. */
  answers: Record<string, Answer[]>;
}

/**
 * Builds a finished game in the tables and moves the room to GAME_OVER. `scores` are the final
 * score_total per player (the head-to-head result).
 */
async function game(
  players: string[],
  rounds: Round[],
  scores: number[],
  categories: unknown[] = [STAD, LAND, EGEN],
) {
  const host = players[0] ?? '';
  const s = await db.rpc<{ room: { id: string; code: string } }>(host, 'create_room', {
    settings: {},
  });
  const roomId = s.room.id;
  for (const p of players.slice(1)) await db.rpc(p, 'join_room', { code: s.room.code });
  for (const [n, r] of rounds.entries()) {
    const roundId = randomUUID();
    await db.sql(
      `insert into rounds (id, room_id, number, letter, categories, participants, state)
       values ($1, $2, $3, $4, $5, $6, 'DONE')`,
      [roundId, roomId, n + 1, r.letter, JSON.stringify(categories), Object.keys(r.answers)],
    );
    for (const [uid, answers] of Object.entries(r.answers)) {
      for (const [index, text, valid] of answers) {
        await db.sql(
          `insert into answers (round_id, user_id, category_index, text, display_text, normalized,
                                is_valid, points)
           values ($1, $2, $3, $4, $4, lower($4), $5, case when $5 then 10 else 0 end)`,
          [roundId, uid, index, text, valid],
        );
      }
    }
  }
  for (const [i, p] of players.entries()) {
    await db.sql('update room_players set score_total = $3 where room_id = $1 and user_id = $2', [
      roomId,
      p,
      scores[i] ?? 0,
    ]);
  }
  // Only what the GAME_OVER capture itself sends is left to inspect.
  await db.clearBroadcasts();
  await db.sql(
    `update rooms set state = 'GAME_OVER', current_round = $2, game_ended_at = now() where id = $1`,
    [roomId, rounds.length],
  );
  return roomId;
}

const extended = (uid: string) => db.rpc<Extended>(uid, 'get_extended_stats', {});

async function proUser(nickname?: string) {
  const uid = await db.createUser(nickname ? { nickname } : {});
  await db.grant(uid, 'pro');
  return uid;
}

describe('get_extended_stats (BJ-272, FR-131)', () => {
  it('is Pro only, takes no keys, and starts empty', async () => {
    const free = await db.createUser();
    expect(await failure(db, free, 'get_extended_stats', {})).toMatchObject({
      code: 'pro_required',
    });
    const pro = await proUser();
    expect(await failure(db, pro, 'get_extended_stats', { all: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'all' },
    });
    expect(await extended(pro)).toEqual({ categories: [], rarestAnswers: [], headToHead: [] });
  });

  it('per-category success rate over the rounds played, library categories only', async () => {
    const a = await proUser();
    const b = await db.createUser();
    await game(
      [a, b],
      [
        {
          letter: 'S',
          answers: {
            [a]: [
              [0, 'Sala', true],
              [1, 'Sverige', false],
              [2, 'Sked', true],
            ],
            [b]: [[0, 'Sala', true]],
          },
        },
        { letter: 'K', answers: { [a]: [[0, 'Kalmar', true]], [b]: [] } },
        { letter: 'M', answers: { [b]: [[0, 'Malmö', true]] } }, // a sat this round out
      ],
      [30, 20],
    );
    const x = await extended(a);
    expect(x.categories).toEqual([
      { categoryId: 'klassiker.stad', name: 'Stad', rounds: 2, valid: 2, rate: 1 },
      { categoryId: 'klassiker.land', name: 'Land', rounds: 2, valid: 0, rate: 0 },
    ]);
    // A second game adds up; the rate keeps two decimals.
    await game(
      [a, b],
      [{ letter: 'U', answers: { [a]: [[1, 'Uganda', true]], [b]: [] } }],
      [10, 10],
    );
    expect((await extended(a)).categories).toEqual([
      { categoryId: 'klassiker.stad', name: 'Stad', rounds: 3, valid: 2, rate: 0.67 },
      { categoryId: 'klassiker.land', name: 'Land', rounds: 3, valid: 1, rate: 0.33 },
    ]);
  });

  it('rarest valid answers: own only, ordered by how often anyone gave them', async () => {
    const a = await proUser();
    const b = await proUser();
    const c = await db.createUser();
    await game(
      [a, b, c],
      [
        {
          letter: 'Ö',
          answers: {
            [a]: [
              [0, 'Örebro', true],
              [1, 'Österrike', true],
            ],
            [b]: [
              [0, 'Örebro', true],
              [1, 'Öland', false],
            ],
            [c]: [[0, 'Örebro', true]],
          },
        },
        { letter: 'Ä', answers: { [a]: [[0, 'Älmhult', true]], [b]: [[0, 'Ängelholm', true]] } },
      ],
      [30, 20, 10],
    );
    const x = await extended(a);
    expect(x.rarestAnswers).toEqual([
      {
        text: 'Älmhult',
        categoryId: 'klassiker.stad',
        category: 'Stad',
        letter: 'Ä',
        seenCount: 1,
      },
      {
        text: 'Österrike',
        categoryId: 'klassiker.land',
        category: 'Land',
        letter: 'Ö',
        seenCount: 1,
      },
      { text: 'Örebro', categoryId: 'klassiker.stad', category: 'Stad', letter: 'Ö', seenCount: 3 },
    ]);
    // b's invalid "Öland" and other players' answers never show up.
    expect((await extended(b)).rarestAnswers.map((r) => r.text)).toEqual(['Ängelholm', 'Örebro']);
    // A later game makes Älmhult less rare for a.
    await game(
      [c, a],
      [{ letter: 'Ä', answers: { [c]: [[0, 'Älmhult', true]], [a]: [[0, 'Älmhult', true]] } }],
      [5, 5],
    );
    expect((await extended(a)).rarestAnswers.map((r) => [r.text, r.seenCount])).toEqual([
      ['Österrike', 1],
      ['Älmhult', 3],
      ['Örebro', 3],
    ]);
  });

  it('keeps at most 10 rarest answers per player', async () => {
    const a = await proUser();
    const b = await db.createUser();
    const words = 'Abc Abd Abe Abf Abg Abh Abi Abj Abk Abl Abm Abn'.split(' ');
    await game(
      [a, b],
      [{ letter: 'A', answers: { [a]: words.map((w, i): Answer => [i, w, true]), [b]: [] } }],
      [1, 0],
      Array.from({ length: 12 }, () => STAD),
    );
    expect((await extended(a)).rarestAnswers).toHaveLength(10);
    const [{ n }] = (await db.sql<{ n: number }>(
      'select count(*)::int as n from player_rare_answers where user_id = $1',
      [a],
    )) as [{ n: number }];
    expect(n).toBeLessThanOrEqual(20);
  });

  it('head-to-head: wins, losses and draws per co-player, most games first', async () => {
    const a = await proUser('Alva');
    const b = await db.createUser({ nickname: 'Bosse', avatar: 'av02' });
    const c = await db.createUser({ nickname: 'Cilla' });
    const d = await db.createUser({ nickname: 'Dino' });
    const r = (p: string[]): Round => ({
      letter: 'K',
      answers: Object.fromEntries(p.map((u) => [u, []])),
    });
    await game([a, b, c], [r([a, b, c])], [30, 20, 30]);
    await game([b, a], [r([a, b])], [40, 10]);
    await game([a, d], [r([a, d])], [5, 1]);
    await db.rpc(a, 'set_block', { userId: d, kind: 'block' });
    const x = await extended(a);
    expect(x.headToHead).toEqual([
      { userId: b, nickname: 'Bosse', avatar: 'av02', games: 2, wins: 1, losses: 1, draws: 0 },
      {
        userId: c,
        nickname: 'Cilla',
        avatar: 'av01',
        games: 1,
        wins: 0,
        losses: 0,
        draws: 1,
      },
    ]);
    // The other side sees the mirror image (when Pro).
    await db.grant(b, 'pro');
    expect((await extended(b)).headToHead).toEqual([
      expect.objectContaining({ userId: a, nickname: 'Alva', games: 2, wins: 1, losses: 1 }),
      expect.objectContaining({ userId: c, games: 1, wins: 0, losses: 1 }),
    ]);
  });

  it('is captured once per game, survives the 24 h deletion and broadcasts nothing', async () => {
    const a = await proUser();
    const b = await db.createUser();
    const roomId = await game(
      [a, b],
      [{ letter: 'L', answers: { [a]: [[0, 'Lund', true]], [b]: [[0, 'Lund', true]] } }],
      [10, 10],
    );
    expect(await db.broadcasts()).toEqual([]);
    const before = await extended(a);
    // A replayed GAME_OVER transition of the same game counts nothing twice.
    await db.sql('select bj.record_game_stats(id, game_ended_at) from rooms where id = $1', [
      roomId,
    ]);
    expect(await extended(a)).toEqual(before);
    await db.sql('delete from rooms where id = $1', [roomId]);
    expect(await extended(a)).toEqual(before);
    expect(before.headToHead).toEqual([expect.objectContaining({ userId: b, draws: 1 })]);
  });

  it('is part of the data export and goes with the account', async () => {
    const a = await db.createUser();
    const b = await proUser();
    await game(
      [a, b],
      [{ letter: 'V', answers: { [a]: [[0, 'Visby', true]], [b]: [[0, 'Vimmerby', true]] } }],
      [10, 20],
    );
    // Non-Pro players can still export what is stored about them.
    const x = await db.rpc<{ extendedStats: Extended }>(a, 'export_my_data', {});
    expect(x.extendedStats.rarestAnswers.map((r) => r.text)).toEqual(['Visby']);
    expect(x.extendedStats.headToHead).toEqual([expect.objectContaining({ userId: b, losses: 1 })]);
    await db.rpc(a, 'delete_my_data', {});
    expect((await extended(b)).headToHead).toEqual([]);
    const left = await db.sql(
      `select 1 from player_category_stats where user_id = $1
       union all select 1 from player_rare_answers where user_id = $1
       union all select 1 from head_to_head where user_id = $1 or opponent_id = $1`,
      [a],
    );
    expect(left).toEqual([]);
  });
});
