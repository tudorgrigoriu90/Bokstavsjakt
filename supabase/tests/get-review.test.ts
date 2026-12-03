import { randomUUID } from 'node:crypto';
import vectors from '../../packages/content/test-vectors/profanity.json';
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
  round: { id: string; categories: { name: string; dict: string | null }[] } | null;
}
interface Group {
  key: string;
  display: string;
  userIds: string[];
  knownWord: boolean;
  autoInvalid: 'wrong_letter' | 'profanity' | null;
}
interface Review {
  categoryIndex: number;
  groups: Group[];
}

const T0 = Date.parse('2026-12-03T20:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A room of `n` players in ANSWERING (letter `letter`) since t = 3; deadline t = 93. */
async function answering(n: number, letter = 'B') {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const players = [host];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    players.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, letter]);
  at(3);
  const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
  return { players, roomId, round: snap.round as NonNullable<Snap['round']> };
}

async function toValidating(uid: string, roomId: string) {
  for (const t of [93, 96]) {
    at(t);
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
    await db.rpc(uid, 'advance_room', { roomId });
  }
}

/** Each player submits `answers[i]` as their answer for category 0, one second apart. */
async function submitCat0(roomId: string, roundId: string, players: string[], answers: string[]) {
  for (const [i, a] of answers.entries()) {
    at(10 + i);
    await db.rpc(players[i] as string, 'submit_answers', {
      roomId,
      roundId,
      answers: [a],
      idempotencyKey: randomUUID(),
    });
  }
}

const review = (uid: string, roomId: string, roundId: string, categoryIndex = 0) =>
  db.rpc<Review>(uid, 'get_review', { roomId, roundId, categoryIndex });

describe('get_review', () => {
  it('hidden before VALIDATING (answers_hidden), then grouped ×N in submission order', async () => {
    const { players, roomId, round } = await answering(6);
    const [p0, p1, p2, p3, p4, p5] = players as [string, string, string, string, string, string];
    await submitCat0(roomId, round.id, players, ['Borås', 'Boden', ' borås', 'Ale', '', 'Boråås']);
    expect(
      (await db.rpcError(p1, 'get_review', { roomId, roundId: round.id, categoryIndex: 0 })).code,
    ).toBe('answers_hidden');
    await toValidating(p0, roomId);

    const r = await review(p1, roomId, round.id);
    expect(r).toEqual({
      categoryIndex: 0,
      groups: [
        { key: 'borås', display: 'Borås', userIds: [p0, p2], knownWord: false, autoInvalid: null },
        { key: 'boden', display: 'Boden', userIds: [p1], knownWord: false, autoInvalid: null },
        {
          key: 'ale',
          display: 'Ale',
          userIds: [p3],
          knownWord: false,
          autoInvalid: 'wrong_letter',
        },
        { key: 'boråås', display: 'Boråås', userIds: [p5], knownWord: false, autoInvalid: null },
      ],
    });
    // Empty answers (and players who never submitted) are not shown.
    expect(r.groups.flatMap((g) => g.userIds)).not.toContain(p4);
    // Another category with no answers at all.
    expect(await review(p1, roomId, round.id, 3)).toEqual({ categoryIndex: 3, groups: [] });
  });

  it('near-identical long answers group by edit distance; invalid ones never mix with valid', async () => {
    const { players, roomId, round } = await answering(4);
    const [p0, p1, p2, p3] = players as [string, string, string, string];
    await submitCat0(roomId, round.id, players, ['Bergsjön', 'Bergsjö', 'Bergsjön', 'Ergsjön']);
    await toValidating(p0, roomId);
    const r = await review(p0, roomId, round.id);
    expect(r.groups.map((g) => [g.key, g.userIds, g.autoInvalid])).toEqual([
      ['bergsjön', [p0, p1, p2], null],
      ['ergsjön', [p3], 'wrong_letter'],
    ]);
  });

  it('known word from the category dictionary ("✓ Känt ord"), any member counts', async () => {
    const { players, roomId, round } = await answering(3);
    const [p0] = players as [string];
    const dict = round.categories[0]?.dict;
    expect(dict).toBeTruthy();
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('sv', $1, 'borås'), ('sv', 'annat', 'boden')`,
      [dict],
    );
    await submitCat0(roomId, round.id, players, ['Borås', 'Boden', 'Bxyz']);
    await toValidating(p0, roomId);
    const r = await review(p0, roomId, round.id);
    expect(r.groups.map((g) => [g.key, g.knownWord])).toEqual([
      ['borås', true],
      ['boden', false],
      ['bxyz', false],
    ]);
  });

  it('a custom category (no dictionary) is never known', async () => {
    const { players, roomId, round } = await answering(2);
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized) values ('sv', 'x', 'bil')`,
    );
    await db.sql(
      `update rounds set categories = jsonb_set(categories, '{0,dict}', 'null') where id = $1`,
      [round.id],
    );
    await submitCat0(roomId, round.id, players, ['Bil']);
    await toValidating(players[0] as string, roomId);
    expect((await review(players[1] as string, roomId, round.id)).groups[0]?.knownWord).toBe(false);
  });

  it('profanity stays masked and is flagged', async () => {
    const bad = vectors.cases.find((c) => c.profane && c.masked === '****' && !/\s/.test(c.input));
    if (!bad) throw new Error('no single-word profane vector');
    const { players, roomId, round } = await answering(2, bad.input.charAt(0).toUpperCase());
    await submitCat0(roomId, round.id, players, [bad.input]);
    await toValidating(players[0] as string, roomId);
    const [g] = (await review(players[1] as string, roomId, round.id)).groups;
    expect(g).toMatchObject({ display: '****', autoInvalid: 'profanity', userIds: [players[0]] });
    expect(JSON.stringify(g)).not.toContain(bad.input);
  });

  it('errors: not_member, wrong round, bad category index', async () => {
    const { players, roomId, round } = await answering(2);
    await toValidating(players[0] as string, roomId);
    const p = { roomId, roundId: round.id, categoryIndex: 0 };
    expect((await db.rpcError(await db.createUser(), 'get_review', p)).code).toBe('not_member');
    expect(
      (await db.rpcError(players[0] as string, 'get_review', { ...p, roundId: randomUUID() })).code,
    ).toBe('wrong_state');
    expect(
      (await db.rpcError(players[0] as string, 'get_review', { ...p, categoryIndex: 8 })).code,
    ).toBe('invalid_payload');
    expect(
      (await db.rpcError(players[0] as string, 'get_review', { ...p, categoryIndex: -1 })).code,
    ).toBe('invalid_payload');
    expect((await db.rpcError(players[0] as string, 'get_review', { ...p, extra: 1 })).code).toBe(
      'invalid_payload',
    );
  });
});
