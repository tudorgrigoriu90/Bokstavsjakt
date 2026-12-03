// Tests for scripts/capacity.mjs (BJ-312): recompute the message budget from the protocol.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DESIGN, LIMITS, perGame, perRound } from '../capacity.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('every realtime event of packages/protocol is modelled', () => {
  const src = readFileSync(`${root}packages/protocol/src/events.ts`, 'utf8');
  const block = /EVENT_PAYLOADS = \{([\s\S]*?)\n\} as const/.exec(src)?.[1] ?? '';
  const protocolEvents = [...block.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).sort();
  assert.ok(protocolEvents.length >= 7, 'parsed the protocol event list');
  const modelled = Object.keys(perRound({ players: 2, categories: 3 }).events)
    .flatMap((k) => (k === 'chat_and_reaction' ? ['chat', 'reaction'] : [k]))
    .sort();
  assert.deepEqual(modelled, protocolEvents);
});

test('per-round messages follow the state machine and the coalescing rules', () => {
  const r = perRound({ players: 10, categories: 8 });
  assert.equal(r.events.state_changed, 12); // reveal, answering, collecting, 8 × validating, results
  assert.equal(r.events.stop_pressed, 1);
  assert.equal(r.events.review_progress, 80); // ≤ 10 milestones per category
  assert.equal(r.events.chat_and_reaction, 15);
  assert.equal(r.total, 108);
  assert.equal(perRound({ players: 2, categories: 8 }).events.review_progress, 16);
});

test('NFR-PERF-4: no client receives more than 300 messages per round, even at the maxima', () => {
  for (const players of [2, 10, 20, 50]) {
    for (const categories of [3, 8, 15]) {
      assert.ok(perRound({ players, categories }).total <= DESIGN.perClientRoundBudget);
    }
  }
  assert.equal(perRound({ players: 50, categories: 15 }).total, 185);
});

test('without review_progress coalescing a 50-player round would break the budget', () => {
  const uncoalesced = 50 * 8 + 12 + 1 + 15;
  assert.ok(uncoalesced > DESIGN.perClientRoundBudget);
});

test('games per month and concurrent rooms follow from the free-plan limits', () => {
  const g = perGame({ players: 4, categories: 8, rounds: 5 });
  assert.equal(g.perClient, 5 * 60 + 4 + 3 + 1 + 15 + 1);
  assert.equal(g.roomTotal, g.perClient * 4);
  assert.equal(g.gamesPerMonth, Math.floor(LIMITS.realtimeMessagesPerMonth / g.roomTotal));
  assert.equal(g.concurrentRooms, 50);
  assert.equal(perGame({ players: 50, categories: 8, rounds: 5 }).concurrentRooms, 4);
});
