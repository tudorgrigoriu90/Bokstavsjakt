import type { RoomSnapshot } from '@bokstavsjakt/protocol';

/**
 * The server deadline of the current phase (docs/API.md §6 "Game loop"): in COLLECTING the grace
 * end, otherwise `room.deadlineAt`. Null when the phase has no deadline (lobby, game over,
 * "Värden går vidare"). Pure, so the client-against-harness test (BJ-403) uses the same rule.
 */
export function phaseDeadline(snapshot: RoomSnapshot): string | null {
  const { state, deadlineAt } = snapshot.room;
  if (state === 'LOBBY' || state === 'GAME_OVER' || state === 'CLOSED') return null;
  if (state === 'COLLECTING') return snapshot.round?.graceUntil ?? deadlineAt;
  return deadlineAt;
}
