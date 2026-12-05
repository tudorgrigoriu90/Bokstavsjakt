import { GRACE_PERIOD_MS } from '@bokstavsjakt/game-core';
import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect } from 'react';

import { remainingMs } from '@/realtime/clock';
import { useAnswers } from '@/stores/answers';

/**
 * Answers are sent this long before the server's grace end, so network latency does not turn a
 * last-second submission into `too_late` (the inputs lock at the same moment). 1 s covers mobile
 * round trips measured against the live backend (OQ-60).
 */
export const SUBMIT_MARGIN_MS = 1000;

const ROUND_STATES = new Set(['ANSWERING', 'COLLECTING', 'VALIDATING']);

/**
 * Drives the answer sheet for the current round (BJ-175): opens / restores the draft, submits
 * once in COLLECTING just before the grace ends (or at once when the round already moved on, e.g.
 * after an app restart), and marks it sent when the server says so (`me.submitted`).
 */
export function useAnswerSubmission(snapshot: RoomSnapshot, clockOffsetMs: number): void {
  const state = snapshot.room.state;
  const roomId = snapshot.room.id;
  const roundId = snapshot.round?.id ?? null;
  const count = snapshot.round?.categories.length ?? 0;
  const submitted = snapshot.me.submitted;
  const inRound = ROUND_STATES.has(state);
  const graceUntil =
    state === 'COLLECTING'
      ? (snapshot.round?.graceUntil ??
        (snapshot.room.deadlineAt
          ? new Date(Date.parse(snapshot.room.deadlineAt) + GRACE_PERIOD_MS).toISOString()
          : null))
      : null;

  useEffect(() => {
    if (roundId && inRound) void useAnswers.getState().start(roomId, roundId, count);
  }, [roomId, roundId, count, inRound]);

  useEffect(() => {
    if (!submitted || !roundId) return;
    const s = useAnswers.getState();
    if (s.roundId === roundId) s.markSent();
  }, [submitted, roundId]);

  useEffect(() => {
    if (!roundId || submitted) return;
    if (state === 'VALIDATING') {
      void useAnswers.getState().submit();
      return;
    }
    if (state !== 'COLLECTING') return;
    const left = (remainingMs(graceUntil, clockOffsetMs, Date.now()) ?? 0) - SUBMIT_MARGIN_MS;
    const id = setTimeout(() => void useAnswers.getState().submit(), Math.max(0, left));
    return () => clearTimeout(id);
  }, [state, roundId, submitted, graceUntil, clockOffsetMs]);
}
