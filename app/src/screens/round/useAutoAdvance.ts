import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect } from 'react';

import { callRpc } from '@/api/rpc';
import { backoffDelay } from '@/lib/backoff';
import { remainingMs } from '@/realtime/clock';
import { useRoom } from '@/stores/room';

/** Waits a little past the deadline so a small clock-offset error does not make the call early. */
export const ADVANCE_SLACK_MS = 300;

/**
 * The server deadline of the current phase (docs/API.md §6 "Game loop"): in COLLECTING the grace
 * end, otherwise `room.deadlineAt`. Null when the phase has no deadline (lobby, game over,
 * "Värden går vidare").
 */
export function phaseDeadline(snapshot: RoomSnapshot): string | null {
  const { state, deadlineAt } = snapshot.room;
  if (state === 'LOBBY' || state === 'GAME_OVER' || state === 'CLOSED') return null;
  if (state === 'COLLECTING') return snapshot.round?.graceUntil ?? deadlineAt;
  return deadlineAt;
}

/**
 * Asks the server to apply a due transition once the phase deadline has passed (PRD §6.9,
 * NFR-REL-4: any client may request it; the server decides). One request per phase; while the
 * room stays at the same version (server clock slightly behind, network error) it retries with
 * backoff. Every answer is a snapshot and goes through `receiveSnapshot`.
 */
export function useAutoAdvance(snapshot: RoomSnapshot, clockOffsetMs: number): void {
  const roomId = snapshot.room.id;
  const version = snapshot.room.stateVersion;
  const deadline = phaseDeadline(snapshot);
  useEffect(() => {
    if (!deadline) return;
    let cancelled = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const retry = () => {
      timer = setTimeout(fire, backoffDelay(attempt++, { baseMs: 1000, maxMs: 10_000 }));
    };
    const fire = async () => {
      try {
        const next = await callRpc('advance_room', { roomId, expectedVersion: version });
        if (cancelled) return;
        useRoom.getState().receiveSnapshot(next);
        if (next.room.stateVersion !== version) return;
      } catch {
        if (cancelled) return;
      }
      retry();
    };
    const wait = (remainingMs(deadline, clockOffsetMs, Date.now()) ?? 0) + ADVANCE_SLACK_MS;
    timer = setTimeout(fire, wait);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [roomId, version, deadline, clockOffsetMs]);
}
