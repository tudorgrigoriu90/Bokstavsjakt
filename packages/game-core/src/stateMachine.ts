/** Room lifecycle states (PRD §6.9, docs/API.md `RoomState`). */
export const ROOM_STATES = [
  'LOBBY',
  'LETTER_REVEAL',
  'ANSWERING',
  'COLLECTING',
  'VALIDATING',
  'ROUND_RESULTS',
  'GAME_OVER',
  'CLOSED',
] as const;
export type RoomState = (typeof ROOM_STATES)[number];

/** Requests that may move a room to another state. */
export const ROOM_EVENTS = [
  'start',
  'reveal_done',
  'stop',
  'timeout',
  'collect_done',
  'review_advance',
  'results_done',
  'rematch',
  'close',
] as const;
export type RoomEvent = (typeof ROOM_EVENTS)[number];

/** Grace period after the answering deadline for answers in flight (PRD §6.3). */
export const GRACE_PERIOD_MS = 3000;
/** Idle time after which a lobby or finished game closes (PRD §6.9). */
export const IDLE_CLOSE_MS = 30 * 60 * 1000;

export interface TransitionContext {
  /** Current version; an accepted transition returns this + 1. */
  stateVersion: number;
  /** Server time (ISO-8601). */
  now: string;
  /** The request comes from the host. */
  byHost: boolean;
  /** Active players in the room. */
  playerCount: number;
  /** Deadline of the current phase (ISO-8601) or null when there is none. */
  deadlineAt: string | null;
  /** Last activity in the room (ISO-8601). */
  lastActivityAt: string;
  /** Current round number (0 before the first round). */
  currentRound: number;
  totalRounds: number;
  /** Category under review in VALIDATING, else null. */
  reviewCategoryIndex: number | null;
  categoryCount: number;
  /** Every eligible reviewer pressed "Klar" for the current category. */
  allReviewersDone: boolean;
  /** End of the answer grace stored on the round (ISO-8601); deadlineAt + 3 s when absent. */
  graceUntil?: string | null;
}

/**
 * `not_due` is internal (not an API error code): the request is legal for this state but its
 * time or "all done" condition is not met yet, so the server returns the snapshot unchanged.
 */
export type TransitionError = 'wrong_state' | 'not_host' | 'not_enough_players' | 'not_due';

export type TransitionResult =
  | {
      ok: true;
      state: RoomState;
      stateVersion: number;
      currentRound: number;
      reviewCategoryIndex: number | null;
    }
  | { ok: false; error: TransitionError };

const reached = (deadline: string | null, now: number, offsetMs = 0): boolean =>
  deadline !== null && now >= Date.parse(deadline) + offsetMs;

/**
 * The single guard for room transitions (PRD §6.9). Allows exactly the diagram's transitions;
 * any other state/event pair is `wrong_state`.
 */
export function nextState(
  state: RoomState,
  event: RoomEvent,
  ctx: TransitionContext,
): TransitionResult {
  const now = Date.parse(ctx.now);
  const go = (
    to: RoomState,
    currentRound = ctx.currentRound,
    reviewCategoryIndex: number | null = null,
  ): TransitionResult => ({
    ok: true,
    state: to,
    stateVersion: ctx.stateVersion + 1,
    currentRound,
    reviewCategoryIndex,
  });
  const fail = (error: TransitionError): TransitionResult => ({ ok: false, error });

  switch (`${state}/${event}`) {
    case 'LOBBY/start':
      if (!ctx.byHost) return fail('not_host');
      if (ctx.playerCount < 2) return fail('not_enough_players');
      return go('LETTER_REVEAL', 1);
    case 'LETTER_REVEAL/reveal_done':
      return reached(ctx.deadlineAt, now) ? go('ANSWERING') : fail('not_due');
    case 'ANSWERING/stop':
      return go('COLLECTING');
    case 'ANSWERING/timeout':
      return reached(ctx.deadlineAt, now) ? go('COLLECTING') : fail('not_due');
    case 'COLLECTING/collect_done':
      return (
        ctx.graceUntil
          ? reached(ctx.graceUntil, now)
          : reached(ctx.deadlineAt, now, GRACE_PERIOD_MS)
      )
        ? go('VALIDATING', undefined, 0)
        : fail('not_due');
    case 'VALIDATING/review_advance': {
      const due =
        ctx.allReviewersDone ||
        reached(ctx.deadlineAt, now) ||
        (ctx.deadlineAt === null && ctx.byHost);
      if (!due) return fail('not_due');
      const next = (ctx.reviewCategoryIndex ?? 0) + 1;
      return next < ctx.categoryCount ? go('VALIDATING', undefined, next) : go('ROUND_RESULTS');
    }
    case 'ROUND_RESULTS/results_done':
      if (!ctx.byHost && !reached(ctx.deadlineAt, now)) return fail('not_due');
      return ctx.currentRound < ctx.totalRounds
        ? go('LETTER_REVEAL', ctx.currentRound + 1)
        : go('GAME_OVER');
    case 'GAME_OVER/rematch':
      return ctx.byHost ? go('LOBBY', 0) : fail('not_host');
    case 'LOBBY/close':
    case 'GAME_OVER/close': {
      const idle = now - Date.parse(ctx.lastActivityAt) >= IDLE_CLOSE_MS;
      return ctx.playerCount === 0 || idle || ctx.byHost ? go('CLOSED') : fail('not_due');
    }
    default:
      return fail('wrong_state');
  }
}

/** STOPP rule options (PRD §6.3, docs/API.md `StopRule`). */
export const STOP_RULES = ['all_filled', 'half_filled', 'any_filled', 'time_only'] as const;
export type StopRule = (typeof STOP_RULES)[number];

/**
 * Whether a player with `filled` of `total` categories answered may press STOPP: all filled,
 * at least half filled, at least one (`any_filled`, "first done", BJ-416: whoever is done first
 * stops the round for everyone, so speed counts), or never (`time_only`).
 */
export function canPressStop(rule: StopRule, filled: number, total: number): boolean {
  switch (rule) {
    case 'all_filled':
      return filled >= total;
    case 'half_filled':
      return filled * 2 >= total;
    case 'any_filled':
      return filled >= 1;
    case 'time_only':
      return false;
  }
}
