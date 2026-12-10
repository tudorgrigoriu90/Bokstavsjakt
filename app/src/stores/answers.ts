import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { ApiError, type ApiErrorCode } from '../api/errors';
import { callRpc } from '../api/rpc';
import { backoffDelay } from '../lib/backoff';
import { randomId } from './analyticsId';

/** Drafts live under `bj.answers.v1.<roomId>.<roundId>` until the server acknowledges them. */
export const ANSWERS_STORAGE_PREFIX = 'bj.answers.v1.';

export function answersStorageKey(roomId: string, roundId: string): string {
  return `${ANSWERS_STORAGE_PREFIX}${roomId}.${roundId}`;
}

/**
 * - `idle`: still editable
 * - `sending` / `retrying`: submit_answers in flight / waiting for the next attempt (inputs locked)
 * - `sent`: acknowledged (also when an earlier submission of this round was accepted)
 * - `too_late`: the server closed the round first (the player scores 0, FR-035)
 * - `failed`: refused for good (not in the round any more)
 */
export type SubmitStatus = 'idle' | 'sending' | 'retrying' | 'sent' | 'too_late' | 'failed';

/** Errors after which retrying cannot help. */
const FINAL: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'wrong_state',
  'not_member',
  'invalid_payload',
  'not_authenticated',
  'room_closed',
  'room_not_found',
]);

interface Draft {
  answers: string[];
  idempotencyKey: string;
}

/**
 * The player's answers for the running round (docs/design/08, FR-032, NFR-REL-1).
 *
 * - One string per category, kept exactly as typed (NFR-COMP-3). Fields subscribe to their own
 *   index so a keystroke re-renders one input only (NFR-PERF-3).
 * - Every change is written to AsyncStorage with the round's idempotency key, so an app killed
 *   mid-round restores its answers and resubmits with the same key (PRD §18 "No lost answers").
 * - `submit()` sends one `submit_answers` and retries with backoff and the same key until it is
 *   acknowledged, `too_late`, refused for good, or the round is left (`reset` / a new round).
 *   The draft is deleted once the outcome is final.
 */
export interface AnswersState {
  roomId: string | null;
  roundId: string | null;
  answers: string[];
  idempotencyKey: string | null;
  status: SubmitStatus;
  /** The sheet was sent on leaving the app and opened again on return (BJ-376). */
  reopened: boolean;
  /** Opens the round's answer sheet and restores a saved draft; no-op for the same round. */
  start: (roomId: string, roundId: string, count: number) => Promise<void>;
  setAnswer: (index: number, value: string) => void;
  /** Delivers the answers (idempotent: a second call joins the first). */
  submit: () => Promise<SubmitStatus>;
  /** The server already has this round's answers (`me.submitted`). */
  markSent: () => void;
  /**
   * BJ-376: opens a sheet sent on leaving the app again while the round runs. The next send uses a
   * new idempotency key, and the server replaces the earlier answers until the grace ends.
   */
  reopen: () => void;
  reset: () => void;
}

const empty = {
  roomId: null,
  roundId: null,
  answers: [] as string[],
  idempotencyKey: null,
  status: 'idle' as SubmitStatus,
  reopened: false,
};

/** Bumped by every new round / reset; a running delivery loop stops when it changes. */
let generation = 0;
let inflight: Promise<SubmitStatus> | null = null;
let ready: Promise<void> = Promise.resolve();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isDraft(value: unknown): value is Draft {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<Draft>;
  return (
    Array.isArray(d.answers) &&
    d.answers.every((a) => typeof a === 'string') &&
    typeof d.idempotencyKey === 'string'
  );
}

async function readDraft(key: string): Promise<Draft | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Drops drafts of other rounds (a round that is over can no longer be submitted). */
async function dropOtherDrafts(keep: string): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const stale = keys.filter((k) => k.startsWith(ANSWERS_STORAGE_PREFIX) && k !== keep);
    if (stale.length > 0) await AsyncStorage.multiRemove(stale);
  } catch {
    // Best effort: a stale draft is harmless.
  }
}

export const useAnswers = create<AnswersState>()((set, get) => {
  const storageKey = () => {
    const { roomId, roundId } = get();
    return roomId && roundId ? answersStorageKey(roomId, roundId) : null;
  };
  const persist = () => {
    const key = storageKey();
    const { answers, idempotencyKey, status } = get();
    if (!key || !idempotencyKey || status === 'sent' || status === 'too_late') return;
    const draft: Draft = { answers, idempotencyKey };
    AsyncStorage.setItem(key, JSON.stringify(draft)).catch(() => undefined);
  };
  const finish = (status: SubmitStatus, gen: number) => {
    if (gen !== generation) return;
    const key = storageKey();
    set({ status });
    if (key) AsyncStorage.removeItem(key).catch(() => undefined);
  };

  const deliver = async (gen: number): Promise<SubmitStatus> => {
    await ready;
    for (let attempt = 0; ; attempt++) {
      if (gen !== generation) return get().status;
      const { roomId, roundId, answers, idempotencyKey } = get();
      if (!roomId || !roundId || !idempotencyKey) return get().status;
      set({ status: 'sending' });
      try {
        await callRpc('submit_answers', { roomId, roundId, answers, idempotencyKey });
        finish('sent', gen);
        return 'sent';
      } catch (err) {
        const code: ApiErrorCode = err instanceof ApiError ? err.code : 'unknown';
        if (code === 'too_late' || FINAL.has(code)) {
          const status = code === 'too_late' ? 'too_late' : 'failed';
          finish(status, gen);
          return status;
        }
      }
      if (gen !== generation) return get().status;
      set({ status: 'retrying' });
      await sleep(backoffDelay(attempt, { baseMs: 500, maxMs: 8000, jitter: 0.3 }));
    }
  };

  return {
    ...empty,
    start: (roomId, roundId, count) => {
      const s = get();
      if (s.roomId === roomId && s.roundId === roundId) return ready;
      generation += 1;
      inflight = null;
      const gen = generation;
      const key = answersStorageKey(roomId, roundId);
      set({
        roomId,
        roundId,
        answers: Array.from({ length: count }, () => ''),
        idempotencyKey: randomId(),
        status: 'idle',
        reopened: false,
      });
      ready = (async () => {
        const draft = await readDraft(key);
        await dropOtherDrafts(key);
        if (gen !== generation || !draft) return;
        // Keep anything typed while the draft loaded; fill the rest from the draft.
        set((cur) => ({
          idempotencyKey: draft.idempotencyKey,
          answers: cur.answers.map((a, i) => (a !== '' ? a : (draft.answers[i] ?? ''))),
        }));
        persist();
      })();
      return ready;
    },
    setAnswer: (index, value) => {
      const s = get();
      if (s.status !== 'idle') return;
      if (index < 0 || index >= s.answers.length || s.answers[index] === value) return;
      set({ answers: s.answers.map((a, i) => (i === index ? value : a)) });
      persist();
    },
    submit: () => {
      const { status, roundId } = get();
      if (!roundId) return Promise.resolve(status);
      if (status === 'sent' || status === 'too_late' || status === 'failed') {
        return Promise.resolve(status);
      }
      inflight ??= deliver(generation);
      return inflight;
    },
    markSent: () => {
      if (get().status === 'sent') return;
      generation += 1;
      inflight = null;
      finish('sent', generation);
    },
    reopen: () => {
      if (get().status !== 'sent') return;
      generation += 1;
      inflight = null;
      set({ status: 'idle', idempotencyKey: randomId(), reopened: true });
      persist();
    },
    reset: () => {
      generation += 1;
      inflight = null;
      set(empty);
    },
  };
});

/** Non-empty answers (whitespace only counts as empty, like the server). */
export function filledCount(answers: readonly string[]): number {
  return answers.filter((a) => a.trim() !== '').length;
}
