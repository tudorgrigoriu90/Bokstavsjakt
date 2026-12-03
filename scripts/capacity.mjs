#!/usr/bin/env node
// Realtime message budget and free-tier capacity (BJ-312, NFR-SCALE-1/2, NFR-PERF-4).
// Models every realtime event of docs/API.md §4 and computes messages per round / game and how
// many games fit in the Supabase free plan. `node scripts/capacity.mjs` prints the tables that
// docs/CAPACITY.md embeds; scripts/check-docs.mjs fails if the doc is stale.
import { fileURLToPath } from 'node:url';

/** Free-plan limits (supabase.com/pricing, verified 2026-12-03, OQ-9). Re-check before releases. */
export const LIMITS = {
  realtimeMessagesPerMonth: 2_000_000,
  concurrentConnections: 200,
};

/** Protocol design constants (docs/API.md §4, PRD §6, NFR-PERF-4). */
export const DESIGN = {
  /** review_progress is sent only when doneCount crosses a 10 % milestone of eligible (≤ 10). */
  reviewProgressMilestones: 10,
  /** chat + reaction events are capped server-side per room (FR-082 per user + room cap). */
  socialEventsPerSecondPerRoom: 1,
  /** ROUND_RESULTS shown ≈ 15 s; chat is not allowed while answering (FR-082). */
  resultsSeconds: 15,
  /** Lobby: player_joined per player, a few settings/host changes, the start. */
  lobbyStateChanges: 3,
  lobbySocialEvents: 15,
  perClientRoundBudget: 300,
};

/**
 * Broadcasts per round in one room; each broadcast reaches every member, so this is also the
 * number of messages each client receives per round.
 * @param {{ players: number, categories: number }} room
 */
export function perRound({ players, categories }) {
  const events = {
    // →LETTER_REVEAL, →ANSWERING, →COLLECTING, →VALIDATING (category 1), C−1 category advances,
    // →ROUND_RESULTS
    state_changed: categories + 4,
    stop_pressed: 1,
    review_progress: categories * Math.min(players, DESIGN.reviewProgressMilestones),
    chat_and_reaction: DESIGN.socialEventsPerSecondPerRoom * DESIGN.resultsSeconds,
    player_joined: 0,
    player_left: 0,
  };
  const total = Object.values(events).reduce((a, b) => a + b, 0);
  return { events, total };
}

/**
 * Messages for a whole game. Supabase counts a broadcast once per receiving client, so the
 * room total is per-client × players (conservative; verify the counting rule at build time).
 * @param {{ players: number, categories: number, rounds: number }} game
 */
export function perGame({ players, categories, rounds }) {
  const lobby = players + DESIGN.lobbyStateChanges + 1 + DESIGN.lobbySocialEvents; // joins, changes, start
  const gameOver = 1; // ROUND_RESULTS → GAME_OVER
  const perClient = rounds * perRound({ players, categories }).total + lobby + gameOver;
  const roomTotal = perClient * players;
  return {
    perClient,
    roomTotal,
    gamesPerMonth: Math.floor(LIMITS.realtimeMessagesPerMonth / roomTotal),
    concurrentRooms: Math.floor(LIMITS.concurrentConnections / players),
  };
}

const fmt = (n) => n.toLocaleString('en-US').replace(/,/g, ' ');

/** The markdown tables embedded in docs/CAPACITY.md. */
export function capacityTables() {
  const categories = 8;
  const rounds = 5;
  const sizes = [2, 4, 10, 50];
  const roundRows = sizes.map((players) => {
    const { events: e, total } = perRound({ players, categories });
    return `| ${players} | ${e.state_changed} | ${e.stop_pressed} | ${e.review_progress} | ${e.chat_and_reaction} | **${total}** |`;
  });
  const worst = perRound({ players: 50, categories: 15 }).total;
  const gameRows = sizes.map((players) => {
    const g = perGame({ players, categories, rounds });
    return `| ${players} | ${fmt(g.perClient)} | ${fmt(g.roomTotal)} | ${fmt(g.gamesPerMonth)} | ${fmt(g.concurrentRooms)} |`;
  });
  return [
    `Per round (${categories} categories), messages received by **each** client:`,
    '',
    '| Players | state_changed | stop_pressed | review_progress | chat + reactions | Total / client |',
    '| ------- | ------------- | ------------ | --------------- | ---------------- | -------------- |',
    ...roundRows,
    '',
    `Worst case allowed by the settings (50 players, 15 categories): **${worst}** per client per round (budget ${DESIGN.perClientRoundBudget}).`,
    '',
    `Per game (${rounds} rounds, ${categories} categories, lobby included):`,
    '',
    '| Players | Messages / client | Messages / game (all clients) | Games / month in 2 M | Concurrent rooms in 200 connections |',
    '| ------- | ----------------- | ----------------------------- | -------------------- | ----------------------------------- |',
    ...gameRows,
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(capacityTables());
