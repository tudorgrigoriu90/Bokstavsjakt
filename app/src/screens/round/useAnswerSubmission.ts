import { GRACE_PERIOD_MS } from '@bokstavsjakt/game-core';
import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { remainingMs } from '@/realtime/clock';
import { filledCount, useAnswers } from '@/stores/answers';

/**
 * Answers are sent this long before the server's grace end, so network latency does not turn a
 * last-second submission into `too_late` (the inputs lock at the same moment). 1 s covers mobile
 * round trips measured against the live backend (OQ-60).
 */
export const SUBMIT_MARGIN_MS = 1000;

const ROUND_STATES = new Set(['ANSWERING', 'COLLECTING', 'VALIDATING']);

/** True unless the app is in the background (a hidden tab on the web). */
function useInForeground(): boolean {
  const [inFront, setInFront] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    // "inactive" (iOS: a banner, the control centre) is not leaving: the app still runs.
    const sub = AppState.addEventListener('change', (s) => setInFront(s !== 'background'));
    return () => sub.remove();
  }, []);
  return inFront;
}

/**
 * Drives the answer sheet for the current round (BJ-175): opens / restores the draft, submits
 * once just before the grace ends (or at once when the round already moved on, e.g. after an app
 * restart), and marks it sent when the server says so (`me.submitted`).
 *
 * No lost answers when the app is not in front (BJ-366, PRD §18). A phone stops timers in the
 * background, and the server takes one submission per round, so:
 * - in the grace period the answers go out at once instead of waiting for the timer;
 * - while answering, a phone sends what is written at once. Back in the app while the round still
 *   runs, the sheet opens again and the next send replaces it (BJ-376). An empty sheet is left
 *   open. A hidden browser tab keeps its connection, so there the answers go
 *   out when the round ends (OQ-79).
 * The timer is armed from the round deadline while answering too, so answers still arrive when
 * the "round is over" message was missed.
 */
export function useAnswerSubmission(snapshot: RoomSnapshot, clockOffsetMs: number): void {
  const state = snapshot.room.state;
  const roomId = snapshot.room.id;
  const roundId = snapshot.round?.id ?? null;
  const count = snapshot.round?.categories.length ?? 0;
  const submitted = snapshot.me.submitted;
  const inRound = ROUND_STATES.has(state);
  const inFront = useInForeground();
  const reopened = useAnswers((s) => s.reopened && s.roundId === roundId);
  /** The round this device sent on leaving the app (BJ-366), to reopen on return (BJ-376). */
  const sentOnLeave = useRef<string | null>(null);
  const afterGrace = (deadlineAt: string | null | undefined) =>
    deadlineAt ? new Date(Date.parse(deadlineAt) + GRACE_PERIOD_MS).toISOString() : null;
  const graceUntil =
    state === 'COLLECTING'
      ? (snapshot.round?.graceUntil ?? afterGrace(snapshot.room.deadlineAt))
      : state === 'ANSWERING'
        ? afterGrace(snapshot.round?.deadlineAt)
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
    if (!inFront || state !== 'ANSWERING' || !roundId || sentOnLeave.current !== roundId) return;
    sentOnLeave.current = null;
    const s = useAnswers.getState();
    if (s.roundId === roundId) s.reopen();
  }, [inFront, state, roundId]);

  useEffect(() => {
    if (!roundId || (submitted && !reopened)) return;
    if (state === 'VALIDATING') {
      void useAnswers.getState().submit();
      return;
    }
    if (state !== 'COLLECTING' && state !== 'ANSWERING') return;
    if (!inFront) {
      const leavingLocksIn =
        Platform.OS !== 'web' && filledCount(useAnswers.getState().answers) > 0;
      if (state === 'COLLECTING' || leavingLocksIn) {
        if (state === 'ANSWERING') sentOnLeave.current = roundId;
        void useAnswers.getState().submit();
        return;
      }
    }
    const left = remainingMs(graceUntil, clockOffsetMs, Date.now());
    // Without a deadline: in the grace period send now, while answering wait for one.
    if (left === null && state === 'ANSWERING') return;
    const id = setTimeout(
      () => void useAnswers.getState().submit(),
      Math.max(0, (left ?? 0) - SUBMIT_MARGIN_MS),
    );
    return () => clearTimeout(id);
  }, [state, roundId, submitted, reopened, graceUntil, clockOffsetMs, inFront]);
}
