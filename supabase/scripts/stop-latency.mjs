#!/usr/bin/env node
// BJ-314 · Manual release check (NFR-PERF-1): STOPP → overlay latency against a real Supabase
// project. N headless clients sign in anonymously, join one room and subscribe to its private
// channel; the host presses STOPP and every client records when `stop_pressed` arrives. The time
// runs from sending press_stop to receiving the broadcast — what another player waits for before
// the overlay shows. Repeats SAMPLES times (a fresh room each) and prints p50 / p95 / max.
// The message-count part of BJ-314 runs in CI (supabase/tests/load.test.ts).
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=<publishable key> \
//   PLAYERS=8 SAMPLES=10 node supabase/scripts/stop-latency.mjs
//
// More than 8 players need a Pro host: also set SUPABASE_SERVICE_ROLE_KEY in the shell (never in a
// file) so the script can grant the test host a 'pro' entitlement. Run it against a staging
// project: it creates anonymous users and rooms. Exit code 1 when p95 > 500 ms.
import { createClient } from '@supabase/supabase-js';

const env = (name, fallback) => {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    process.stderr.write(`missing ${name}\n`);
    process.exit(2);
  }
  return v;
};
const URL = env('SUPABASE_URL');
const KEY = env('SUPABASE_PUBLISHABLE_KEY');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PLAYERS = Number(env('PLAYERS', '8'));
const SAMPLES = Number(env('SAMPLES', '10'));
const P95_BUDGET_MS = 500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function rpc(client, name, p = {}) {
  const { data, error } = await client.rpc(name, { p });
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

/** One signed-in anonymous player with a profile. */
async function player() {
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw new Error(`signInAnonymously: ${error.message}`);
  await client.realtime.setAuth(data.session.access_token);
  await rpc(client, 'ensure_profile');
  return { client, userId: data.user.id };
}

async function grantPro(userId) {
  if (!SERVICE_KEY)
    throw new Error(`PLAYERS=${PLAYERS} needs SUPABASE_SERVICE_ROLE_KEY for a Pro host`);
  const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { error } = await admin
    .from('entitlements')
    .upsert({ user_id: userId, product_id: 'pro', active: true, source: 'load-test' });
  if (error) throw new Error(`grant pro: ${error.message}`);
}

function subscribe(client, roomId, onStop) {
  return new Promise((resolve, reject) => {
    const channel = client
      .channel(`room:${roomId}`, { config: { private: true } })
      .on('broadcast', { event: 'stop_pressed' }, onStop)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve(channel);
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(status));
      });
  });
}

/** One room, one STOPP; returns each other client's latency in ms. */
async function sample(players) {
  const [host, ...guests] = players;
  const created = await rpc(host.client, 'create_room', {
    settings: { maxPlayers: Math.max(PLAYERS, 2), timePreset: 'snabb' },
  });
  const roomId = created.room.id;
  for (const g of guests) await rpc(g.client, 'join_room', { code: created.room.code });

  let sentAt = 0;
  const arrivals = [];
  const channels = await Promise.all(
    guests.map((g) => subscribe(g.client, roomId, () => arrivals.push(performance.now() - sentAt))),
  );
  await rpc(host.client, 'start_game', { roomId });
  await sleep(3500); // letter reveal
  const snap = await rpc(host.client, 'advance_room', { roomId });
  const categories = snap.round.categories.length;

  sentAt = performance.now();
  await rpc(host.client, 'press_stop', { roomId, roundId: snap.round.id, filledCount: categories });
  const deadline = Date.now() + 5000;
  while (arrivals.length < guests.length && Date.now() < deadline) await sleep(20);

  await rpc(host.client, 'close_room', { roomId }).catch(() => undefined);
  await Promise.all(channels.map((c) => c.unsubscribe()));
  if (arrivals.length < guests.length) {
    process.stderr.write(
      `room ${roomId}: ${guests.length - arrivals.length} clients got no stop_pressed\n`,
    );
  }
  return arrivals;
}

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function main() {
  const players = [];
  for (let i = 0; i < PLAYERS; i++) players.push(await player());
  if (PLAYERS > 8) await grantPro(players[0].userId);

  const all = [];
  for (let s = 0; s < SAMPLES; s++) {
    all.push(...(await sample(players)));
    process.stdout.write(`sample ${s + 1}/${SAMPLES}: ${all.length} arrivals\n`);
  }
  const sorted = all.sort((a, b) => a - b);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  const max = sorted[sorted.length - 1];
  process.stdout.write(
    `STOPP → stop_pressed, ${PLAYERS} players, ${SAMPLES} rooms: ` +
      `p50 ${p50.toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, max ${max.toFixed(0)} ms ` +
      `(budget p95 ≤ ${P95_BUDGET_MS} ms)\n`,
  );
  process.exit(p95 <= P95_BUDGET_MS ? 0 : 1);
}

main().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exit(2);
});
