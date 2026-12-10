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
  round: { id: string } | null;
  players: { userId: string }[];
}
interface Submitted {
  accepted: boolean;
  receivedAt: string;
}
interface AnswerRow {
  user_id: string;
  category_index: number;
  text: string;
  display_text: string;
  normalized: string;
  auto_invalid_reason: string | null;
}

const T0 = Date.parse('2026-12-03T19:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** ANSWERING since t = 3 with letter `letter` (normal preset: deadline t = 93, grace to t = 96). */
async function answering(letter = 'B', n = 3) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, letter]);
  at(3);
  const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
  return { host, guests, roomId, roundId: snap.round?.id as string };
}

const submit = (
  uid: string,
  roomId: string,
  roundId: string,
  answers: string[],
  key = randomUUID(),
) => db.rpc<Submitted>(uid, 'submit_answers', { roomId, roundId, answers, idempotencyKey: key });
const submitError = (uid: string, p: object) => db.rpcError(uid, 'submit_answers', p);

const stored = (roundId: string, uid: string) =>
  db.sql<AnswerRow>(
    `select user_id, category_index, text, display_text, normalized, auto_invalid_reason
       from answers where round_id = $1 and user_id = $2 order by category_index`,
    [roundId, uid],
  );

/** Keeps everyone connected and advances at time t. */
async function advanceAt(t: number, uid: string, roomId: string) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId });
}

describe('submit_answers', () => {
  it('stores sanitised, normalised answers with automatic invalidity; one row per category', async () => {
    const { host, roomId, roundId } = await answering('B');
    at(40);
    const long = `B${'o'.repeat(39)}`; // 40 code points: the maximum
    const r = await submit(host, roomId, roundId, [
      '  Borås ',
      'Belgien',
      'Ångermanälven',
      '',
      long,
      ' !! ',
    ]);
    expect(r).toEqual({ accepted: true, receivedAt: iso(40) });

    const rows = await stored(roundId, host);
    expect(rows).toHaveLength(8);
    expect(rows.map((a) => [a.text, a.auto_invalid_reason])).toEqual([
      ['Borås', null],
      ['Belgien', null],
      ['Ångermanälven', 'wrong_letter'],
      ['', 'empty'],
      [long, null],
      ['!!', 'empty'],
      ['', 'empty'],
      ['', 'empty'],
    ]);
    expect(rows[0]).toMatchObject({ normalized: 'borås', display_text: 'Borås' });
    const [sub] = await db.sql(
      'select filled_count, received_at from round_submissions where round_id = $1 and user_id = $2',
      [roundId, host],
    );
    expect(sub).toEqual({ filled_count: 4, received_at: new Date(iso(40)) });
  });

  it('profanity is auto-invalid and masked for others; the original text stays server-side', async () => {
    const bad = vectors.cases.find((c) => c.profane && c.masked === '****' && !/\s/.test(c.input));
    if (!bad) throw new Error('no single-word profane vector');
    const letter = bad.input.charAt(0).toUpperCase();
    const { host, roomId, roundId } = await answering(letter);
    await submit(host, roomId, roundId, [bad.input]);
    const [row] = await stored(roundId, host);
    expect(row).toMatchObject({
      text: bad.input,
      display_text: '****',
      auto_invalid_reason: 'profanity',
    });
  });

  it('accepted until deadline + 3 s + 1 s slack while still collecting (BJ-376: 3.9 / 4.0 / 4.1 s)', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const [g1, g2] = guests as [string, string];
    at(96.9);
    expect((await submit(host, roomId, roundId, ['Bil'])).accepted).toBe(true);
    at(97);
    expect((await submit(g1, roomId, roundId, ['Bil'])).accepted).toBe(true);
    at(97.1);
    expect(
      (await submitError(g2, { roomId, roundId, answers: ['Bil'], idempotencyKey: randomUUID() }))
        .code,
    ).toBe('too_late');
  });

  it('the slack never reopens a round that already moved to VALIDATING (BJ-376)', async () => {
    const { host, guests, roomId } = await answering();
    const round = await db.sql<{ id: string }>('select id from rounds where room_id = $1', [
      roomId,
    ]);
    const roundId = (round[0] as { id: string }).id;
    expect((await advanceAt(96, host, roomId)).room.state).toBe('VALIDATING');
    at(96.5);
    expect(
      (
        await submitError(guests[0] as string, {
          roomId,
          roundId,
          answers: ['Bil'],
          idempotencyKey: randomUUID(),
        })
      ).code,
    ).toBe('too_late');
  });

  it('after STOPP the grace runs from the stop, also before anyone advanced the room', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const g = guests[0] as string;
    at(20);
    await db.rpc(host, 'press_stop', {
      roomId,
      roundId,
      answers: Array.from({ length: 8 }, () => 'Bil'),
      idempotencyKey: randomUUID(),
    });
    at(24);
    expect((await submit(g, roomId, roundId, ['Bil'])).accepted).toBe(true);
    at(24.1);
    expect(
      (
        await submitError(guests[1] as string, {
          roomId,
          roundId,
          answers: [],
          idempotencyKey: randomUUID(),
        })
      ).code,
    ).toBe('too_late');
  });

  it('idempotent: the same key is a no-op; another key replaces the answers until the grace ends (BJ-376)', async () => {
    const { host, roomId, roundId } = await answering();
    const key = randomUUID();
    at(10);
    expect(await submit(host, roomId, roundId, ['Bil'], key)).toEqual({
      accepted: true,
      receivedAt: iso(10),
    });
    at(11);
    expect(await submit(host, roomId, roundId, ['Bil'], key)).toEqual({
      accepted: true,
      receivedAt: iso(10),
    });
    const later = randomUUID();
    at(12);
    expect(await submit(host, roomId, roundId, ['Båt', 'Banan'], later)).toEqual({
      accepted: true,
      receivedAt: iso(12),
    });
    expect((await stored(roundId, host)).map((r) => r.text).slice(0, 2)).toEqual(['Båt', 'Banan']);
    expect(await stored(roundId, host)).toHaveLength(8);
    // After the grace: the last accepted key still answers the same, another key does not count.
    at(200);
    expect((await submit(host, roomId, roundId, ['Båt', 'Banan'], later)).accepted).toBe(true);
    expect(await submit(host, roomId, roundId, ['Bil'], randomUUID())).toEqual({
      accepted: false,
      receivedAt: iso(12),
    });
    expect((await stored(roundId, host))[0]?.text).toBe('Båt');
  });

  it('racing submissions of one player: one complete sheet is kept (the last one wins)', async () => {
    const { host, roomId, roundId } = await answering();
    await Promise.all(
      ['Bil', 'Båt', 'Buss', 'Berg'].map((a) => submit(host, roomId, roundId, [a])),
    );
    const rows = await stored(roundId, host);
    expect(rows).toHaveLength(8);
    expect(['Bil', 'Båt', 'Buss', 'Berg']).toContain(rows[0]?.text);
  });

  it('others cannot read answers before VALIDATING; then only display_text', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const g = guests[0] as string;
    await submit(host, roomId, roundId, ['Bil']);
    const readAs = (uid: string) =>
      db.asUser(uid, (q) =>
        q<{ user_id: string }>('select user_id from answers where round_id = $1', [roundId]),
      );
    expect(await readAs(g)).toEqual([]);
    expect(await readAs(host)).toHaveLength(8);
    await expect(
      db.asUser(g, (q) => q('select text from answers where round_id = $1', [roundId])),
    ).rejects.toThrow(/permission denied/);
    await advanceAt(93, host, roomId);
    expect((await advanceAt(96, host, roomId)).room.state).toBe('VALIDATING');
    expect(await readAs(g)).toHaveLength(8);
  });

  it('a stopper who replaces the sheet with one below the STOPP rule is recorded (OQ-42, BJ-390)', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const g = guests[0] as string;
    at(20);
    await db.rpc(host, 'press_stop', {
      roomId,
      roundId,
      answers: Array.from({ length: 8 }, () => 'Bil'),
      idempotencyKey: randomUUID(),
    });
    await submit(g, roomId, roundId, ['Bil']);
    expect(await db.sql('select stop_claim_ok from rounds where id = $1', [roundId])).toEqual([
      { stop_claim_ok: true },
    ]);
    await submit(host, roomId, roundId, ['Bil', 'Belgien']);
    expect(await db.sql('select stop_claim_ok from rounds where id = $1', [roundId])).toEqual([
      { stop_claim_ok: false },
    ]);

    const fair = await answering();
    at(20);
    await db.rpc(fair.host, 'press_stop', {
      roomId: fair.roomId,
      roundId: fair.roundId,
      answers: Array.from({ length: 8 }, () => 'Bil'),
      idempotencyKey: randomUUID(),
    });
    await submit(
      fair.host,
      fair.roomId,
      fair.roundId,
      Array.from({ length: 8 }, () => 'Bil'),
    );
    expect(await db.sql('select stop_claim_ok from rounds where id = $1', [fair.roundId])).toEqual([
      { stop_claim_ok: true },
    ]);
  });

  it('players who never submit stay in the game', async () => {
    const { host, guests, roomId, roundId } = await answering();
    await submit(host, roomId, roundId, ['Bil']);
    await advanceAt(93, host, roomId);
    const s = await advanceAt(96, host, roomId);
    expect(s.room.state).toBe('VALIDATING');
    expect(s.players.map((p) => p.userId).sort()).toEqual([host, ...guests].sort());
    expect(await stored(roundId, guests[0] as string)).toEqual([]);
  });

  it('wrong_state, not_member and invalid payloads', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const ok = { roomId, roundId, answers: ['Bil'], idempotencyKey: randomUUID() };
    expect((await submitError(await db.createUser(), ok)).code).toBe('not_member');
    expect((await submitError(host, { ...ok, roundId: randomUUID() })).code).toBe('wrong_state');
    expect((await submitError(host, { ...ok, answers: Array(9).fill('B') })).code).toBe(
      'invalid_payload',
    );
    expect((await submitError(host, { ...ok, answers: [1] })).code).toBe('invalid_payload');
    expect((await submitError(host, { ...ok, answers: 'Bil' })).code).toBe('invalid_payload');
    expect((await submitError(host, { ...ok, answers: ['B'.repeat(41)] })).code).toBe(
      'invalid_payload',
    );
    expect((await submitError(host, { ...ok, idempotencyKey: 'x' })).code).toBe('invalid_payload');
    expect((await submitError(host, { ...ok, idempotencyKey: undefined })).code).toBe(
      'invalid_payload',
    );

    // Not a participant of this round (waiting for the next one).
    const w = guests[1] as string;
    await db.sql('update rounds set participants = array_remove(participants, $2) where id = $1', [
      roundId,
      w,
    ]);
    expect((await submitError(w, ok)).code).toBe('wrong_state');

    // LETTER_REVEAL: the round has not started yet.
    const early = await answering();
    await db.sql("update rounds set state = 'LETTER_REVEAL', started_at = null where id = $1", [
      early.roundId,
    ]);
    expect(
      (await submitError(early.host, { ...ok, roomId: early.roomId, roundId: early.roundId })).code,
    ).toBe('wrong_state');
  });
});
