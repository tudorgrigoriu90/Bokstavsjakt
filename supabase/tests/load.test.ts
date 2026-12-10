// BJ-314 · Load simulation (NFR-PERF-1, NFR-PERF-4): 50 simulated clients play one full round
// against the SQL harness — concurrent advances, answers, STOPP, 8 review screens with reports,
// results — and every realtime message a client would receive is counted. Each broadcast on the
// room topic reaches every member, so per-client messages = broadcasts on the topic.
// docs/CAPACITY.md records these numbers; the STOPP → overlay latency run against a real
// Supabase project is manual (supabase/scripts/stop-latency.mjs).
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

const PLAYERS = 50;
const CATEGORIES = 8;
const BUDGET = 300; // NFR-PERF-4: realtime messages per client per round

interface Snap {
  room: { id: string; state: string };
  round: { id: string } | null;
  results: { players: unknown[]; categories: { answers: unknown[] }[] }[] | null;
}

const T0 = Date.parse('2026-12-05T22:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));

/** Every client calls `fn` at the same moment (what the app does at a deadline). */
const everyone = <T>(clients: string[], fn: (uid: string, i: number) => Promise<T>) =>
  Promise.all(clients.map((uid, i) => fn(uid, i)));

// A few words per letter-B category so answers collide (×N groups) and differ.
const WORDS = ['Borås', 'Bil', 'Banan', 'Berg', 'Björn', 'Båt', 'Boll', 'Bok', 'Bagare', 'Bergen'];

describe('50-player round (BJ-314)', () => {
  it(`stays within ${BUDGET} realtime messages per client and closes every screen`, async () => {
    at(0);
    const host = await db.createUser();
    await db.grant(host, 'pro');
    const created = await db.rpc<Snap>(host, 'create_room', {
      settings: { maxPlayers: PLAYERS, timePreset: 'snabb', reviewTimer: 30 },
    });
    const roomId = created.room.id;
    const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
      roomId,
    ])) as [{ code: string }];
    const clients = [host];
    for (let i = 1; i < PLAYERS; i++) {
      const uid = await db.createUser();
      await db.rpc(uid, 'join_room', { code });
      clients.push(uid);
    }
    await db.clearBroadcasts();

    // LETTER_REVEAL → ANSWERING: all 50 clients hit advance_room at the reveal deadline.
    await db.rpc(host, 'start_game', { roomId });
    await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
    at(3);
    const answering = await everyone(clients, (uid) =>
      db.rpc<Snap>(uid, 'advance_room', { roomId }),
    );
    expect(new Set(answering.map((s) => s.room.state))).toEqual(new Set(['ANSWERING']));
    const roundId = answering[0]?.round?.id as string;

    // The host fills every category and presses STOPP; everyone's answers arrive in the grace.
    at(30);
    const stop = Date.now();
    await db.rpc(host, 'press_stop', {
      roomId,
      roundId,
      answers: Array.from({ length: CATEGORIES }, () => 'Bil'),
      idempotencyKey: randomUUID(),
    });
    const stopMs = Date.now() - stop;
    at(31);
    const submitted = await everyone(clients, (uid, i) =>
      db.rpc<{ accepted: boolean }>(uid, 'submit_answers', {
        roomId,
        roundId,
        answers: Array.from(
          { length: CATEGORIES },
          (_, c) => WORDS[(i + c) % WORDS.length] as string,
        ),
        idempotencyKey: randomUUID(),
      }),
    );
    expect(submitted.every((r) => r.accepted)).toBe(true);
    at(33);
    await everyone(clients, (uid) => db.rpc(uid, 'advance_room', { roomId }));

    // 8 review screens: everyone presses Klar at once, a third of them with two reports.
    for (let c = 0; c < CATEGORIES; c++) {
      at(35 + c * 5);
      await everyone(clients, (uid, i) =>
        db.rpc(uid, 'submit_reviews', {
          roomId,
          roundId,
          categoryIndex: c,
          reportedUserIds:
            i % 3 === 0 ? [clients[(i + 1) % PLAYERS], clients[(i + 2) % PLAYERS]] : [],
        }),
      );
    }
    const done = await db.rpc<Snap>(host, 'get_room_snapshot', { roomId });
    expect(done.room.state).toBe('ROUND_RESULTS');
    expect(done.results?.[0]?.players).toHaveLength(PLAYERS);

    const msgs = await db.broadcasts(`room:${roomId}`);
    const byType: Record<string, number> = {};
    for (const m of msgs) byType[m.event] = (byType[m.event] ?? 0) + 1;
    // Per client (every broadcast reaches each of the 50 clients).
    expect(byType).toEqual({
      state_changed: CATEGORIES + 4,
      stop_pressed: 1,
      review_progress: CATEGORIES * 10,
    });
    expect(msgs.length).toBeLessThanOrEqual(BUDGET);
    const finals = msgs
      .filter((m) => m.event === 'review_progress')
      .map((m) => m.payload.payload as { categoryIndex: number; doneCount: number });
    for (let c = 0; c < CATEGORIES; c++) {
      expect(finals.filter((p) => p.categoryIndex === c).map((p) => p.doneCount)).toEqual([
        5, 10, 15, 20, 25, 30, 35, 40, 45, 50,
      ]);
    }

    // The ROUND_RESULTS broadcast is the biggest message of the round; keep it well below the
    // realtime payload limit (docs/CAPACITY.md).
    const largest = Math.max(...msgs.map((m) => Buffer.byteLength(JSON.stringify(m.payload))));
    expect(largest).toBeLessThan(256 * 1024);
    // Server time of the STOPP call under the harness (the network part is measured manually).
    expect(stopMs).toBeLessThan(500);
  });
});
