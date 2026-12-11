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

interface Snap {
  room: { state: string; stateVersion: number; deadlineAt: string | null };
  round: {
    id: string;
    deadlineAt: string | null;
    graceUntil: string | null;
    stoppedBy: string | null;
  } | null;
}

const T0 = Date.parse('2026-12-03T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A room with `n` players in ANSWERING since t = 3 (normal preset: deadline t = 93). */
async function answering(settings: object = {}, n = 3) {
  at(0);
  const host = await db.createUser({ nickname: 'Värden' });
  const s = await db.rpc<Snap & { room: { id: string } }>(host, 'create_room', { settings });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser({ nickname: `Gäst${i}` });
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  at(3);
  const snap = await db.rpc<Snap>(host, 'advance_room', { roomId });
  expect(snap.room.state).toBe('ANSWERING');
  const roundId = snap.round?.id as string;
  return { host, guests, roomId, roundId, code };
}

/** STOPP with the stopper's sheet: `filled` non-empty answers (BJ-390). */
const sheet = (filled: number) => Array.from({ length: filled }, () => 'Bil');
const press = (uid: string, roomId: string, roundId: string, filled: number) =>
  db.rpc<Snap>(uid, 'press_stop', {
    roomId,
    roundId,
    answers: sheet(filled),
    idempotencyKey: randomUUID(),
  });
const pressError = (uid: string, roomId: string, roundId: string, filled: number) =>
  db.rpcError(uid, 'press_stop', {
    roomId,
    roundId,
    answers: sheet(filled),
    idempotencyKey: randomUUID(),
  });

describe('press_stop', () => {
  it("counts the stopper's real answers, not a claim (BJ-390)", async () => {
    const { host, roomId, roundId } = await answering();
    at(20);
    // An old client's bare claim is refused, whatever it says.
    expect((await db.rpcError(host, 'press_stop', { roomId, roundId, filledCount: 8 })).code).toBe(
      'stop_not_allowed',
    );
    // Eight answers of which two are blank (or only invisible characters) count as six.
    const blanks = [...sheet(6), '', '\u200b'];
    expect(
      (
        await db.rpcError(host, 'press_stop', {
          roomId,
          roundId,
          answers: blanks,
          idempotencyKey: randomUUID(),
          filledCount: 8,
        })
      ).code,
    ).toBe('stop_not_allowed');
    // The refused STOPP stored nothing.
    expect(await db.sql('select 1 from round_submissions where round_id = $1', [roundId])).toEqual(
      [],
    );
    const key = randomUUID();
    const s = await db.rpc<Snap>(host, 'press_stop', {
      roomId,
      roundId,
      answers: sheet(8),
      idempotencyKey: key,
    });
    expect(s.room.state).toBe('COLLECTING');
    expect(
      await db.sql(
        'select r.stop_claim_ok, s.filled_count, s.idempotency_key from rounds r join round_submissions s on s.round_id = r.id where r.id = $1',
        [roundId],
      ),
    ).toEqual([{ stop_claim_ok: true, filled_count: 8, idempotency_key: key }]);
    // The follow-up submit with the same key is a no-op.
    expect(
      (
        await db.rpc<{ accepted: boolean }>(host, 'submit_answers', {
          roomId,
          roundId,
          answers: sheet(8),
          idempotencyKey: key,
        })
      ).accepted,
    ).toBe(true);
  });

  it('all_filled: every category filled; deadline = now, COLLECTING, stop_pressed with grace', async () => {
    const { host, guests, roomId, roundId } = await answering();
    const g = guests[0] as string;
    at(20);
    expect((await pressError(g, roomId, roundId, 7)).code).toBe('stop_not_allowed');
    const before = (await db.rpc<Snap>(g, 'get_room_snapshot', { roomId })).room.stateVersion;
    await db.clearBroadcasts();

    const s = await press(g, roomId, roundId, 8);
    expect(s.room).toMatchObject({
      state: 'COLLECTING',
      deadlineAt: iso(20),
      stateVersion: before + 1,
    });
    expect(s.round).toMatchObject({ deadlineAt: iso(20), graceUntil: iso(23), stoppedBy: g });
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual(['state_changed', 'stop_pressed']);
    expect(msgs[1]?.payload.payload).toEqual({
      userId: g,
      nickname: 'Gäst1',
      graceUntil: iso(23),
    });
    // The claim is kept so submit_answers can check it against the stopper's answers.
    expect(await db.sql('select stop_filled_count from rounds where id = $1', [roundId])).toEqual([
      { stop_filled_count: 8 },
    ]);
    // Collecting ends at the new deadline + 3 s.
    at(23);
    expect((await db.rpc<Snap>(host, 'advance_room', { roomId })).room.state).toBe('VALIDATING');
  });

  it('half_filled needs ceil(n/2) categories', async () => {
    const { host, roomId, roundId } = await answering({ stopRule: 'half_filled' });
    expect((await pressError(host, roomId, roundId, 3)).code).toBe('stop_not_allowed');
    expect((await press(host, roomId, roundId, 4)).round?.stoppedBy).toBe(host);

    const odd = await answering({ stopRule: 'half_filled' });
    // Five categories in this round: ceil(5/2) = 3.
    await db.sql(
      "update rounds set categories = jsonb_path_query_array(categories, '$[0 to 4]') where id = $1",
      [odd.roundId],
    );
    expect((await pressError(odd.host, odd.roomId, odd.roundId, 2)).code).toBe('stop_not_allowed');
    expect((await press(odd.host, odd.roomId, odd.roundId, 3)).room.state).toBe('COLLECTING');
  });

  it('any_filled ("first done", BJ-416): one answer is enough, and it stops the round for all', async () => {
    const { host, guests, roomId, roundId } = await answering({ stopRule: 'any_filled' });
    const g = guests[0] as string;
    expect((await pressError(g, roomId, roundId, 0)).code).toBe('stop_not_allowed');
    const stopped = await press(g, roomId, roundId, 1);
    expect(stopped.room.state).toBe('COLLECTING');
    expect(stopped.round?.stoppedBy).toBe(g);
    // The host, with nothing sent yet, is in the same COLLECTING phase.
    const seen = await db.rpc<{ room: { state: string } }>(host, 'get_room_snapshot', { roomId });
    expect(seen.room.state).toBe('COLLECTING');
  });

  it('time_only never allows STOPP', async () => {
    const { host, roomId, roundId } = await answering({ stopRule: 'time_only' });
    expect((await pressError(host, roomId, roundId, 8)).code).toBe('stop_not_allowed');
  });

  it('a second press (or one racing it) is a no-op: one stop, one broadcast pair', async () => {
    const { host, guests, roomId, roundId } = await answering();
    at(30);
    await db.clearBroadcasts();
    const results = await Promise.all(
      [host, ...guests, host].map((u) => press(u, roomId, roundId, 8)),
    );
    expect(new Set(results.map((r) => r.room.state))).toEqual(new Set(['COLLECTING']));
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual(['state_changed', 'stop_pressed']);
    const first = (msgs[1]?.payload.payload as { userId: string }).userId;

    at(31);
    const again = await press(guests[0] as string, roomId, roundId, 8);
    expect(again.round).toMatchObject({ stoppedBy: first, deadlineAt: iso(30) });
    expect(await db.broadcasts(`room:${roomId}`)).toHaveLength(2);
  });

  it('after the deadline the timeout wins (stoppedBy null) and the press is a no-op', async () => {
    const { host, roomId, roundId } = await answering();
    at(93);
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(93)]);
    const s = await press(host, roomId, roundId, 8);
    expect(s.room.state).toBe('COLLECTING');
    expect(s.round).toMatchObject({ stoppedBy: null, deadlineAt: iso(93), graceUntil: iso(96) });
  });

  it('wrong_state outside ANSWERING, for another round and for a player waiting to join', async () => {
    at(0);
    const host = await db.createUser();
    const s = await db.rpc<Snap & { room: { id: string } }>(host, 'create_room', { settings: {} });
    const fake = '00000000-0000-4000-8000-000000000000';
    expect((await pressError(host, s.room.id, fake, 8)).code).toBe('wrong_state');

    const r = await answering();
    expect((await pressError(r.host, r.roomId, fake, 8)).code).toBe('wrong_state');
    // A player waiting for the next round is not playing this one.
    await db.sql('update room_players set waiting = true where room_id = $1 and user_id = $2', [
      r.roomId,
      r.guests[1],
    ]);
    await db.sql('update rounds set participants = array_remove(participants, $2) where id = $1', [
      r.roundId,
      r.guests[1],
    ]);
    expect((await pressError(r.guests[1] as string, r.roomId, r.roundId, 8)).code).toBe(
      'wrong_state',
    );

    // LETTER_REVEAL of the next round.
    await db.sql("update rooms set state = 'LETTER_REVEAL', deadline_at = $2 where id = $1", [
      r.roomId,
      iso(1000),
    ]);
    expect((await pressError(r.host, r.roomId, r.roundId, 8)).code).toBe('wrong_state');
  });

  it('rejects bad payloads and non-members', async () => {
    const { host, roomId, roundId } = await answering();
    expect((await pressError(host, roomId, roundId, 9)).code).toBe('invalid_payload');
    expect((await db.rpcError(host, 'press_stop', { roomId })).code).toBe('invalid_payload');
    expect(
      (
        await db.rpcError(host, 'press_stop', {
          roomId,
          roundId,
          answers: 'Bil',
          idempotencyKey: randomUUID(),
        })
      ).code,
    ).toBe('invalid_payload');
    expect((await pressError(await db.createUser(), roomId, roundId, 8)).code).toBe('not_member');
  });
});
