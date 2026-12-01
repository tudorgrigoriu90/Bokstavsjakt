/** Reasons an answer is invalid before review (`profanity` comes from the content filter). */
export type AutoInvalid = 'empty' | 'wrong_letter' | 'profanity';

/** Why an answer ended up invalid; matches `RoundResult.reason` in docs/API.md. */
export type InvalidReason = AutoInvalid | 'reported' | 'host';

export interface ValidityInput {
  /** Author of the answer. */
  authorId: string;
  /** Players taking part in this round and still active (left players and late joiners excluded). */
  activePlayerIds: readonly string[];
  /** Every report received for this answer (may contain self-reports or stale reporters). */
  reporterIds: readonly string[];
  /** Automatic invalidity decided before review, if any. */
  autoInvalid: AutoInvalid | null;
  /** Host decision when host override is enabled: true = valid, false = invalid, null = none. */
  hostOverride: boolean | null;
}

export interface ValidityDecision {
  valid: boolean;
  reason: InvalidReason | null;
  /** Counted reports (distinct eligible reporters). */
  reports: number;
  /** Eligible reviewers: active players other than the author. */
  eligible: number;
  /** The override that decided the answer, or null. */
  hostOverride: boolean | null;
}

/** Reports needed to invalidate: strictly more than half of the eligible reviewers. */
export function reportsNeededToInvalidate(eligible: number): number {
  return Math.floor(eligible / 2) + 1;
}

/**
 * Peer-review decision (PRD §6.6). Precedence: automatic invalidity, then host override, then
 * reports (> 50 % of eligible reviewers; a tie stays valid). Self-reports and reports from
 * players who are not eligible reviewers are ignored.
 */
export function decideValidity(input: ValidityInput): ValidityDecision {
  const reviewers = new Set(input.activePlayerIds.filter((id) => id !== input.authorId));
  const eligible = reviewers.size;
  if (input.autoInvalid !== null) {
    return { valid: false, reason: input.autoInvalid, reports: 0, eligible, hostOverride: null };
  }
  const reports = new Set(input.reporterIds.filter((id) => reviewers.has(id))).size;
  if (input.hostOverride !== null) {
    return {
      valid: input.hostOverride,
      reason: input.hostOverride ? null : 'host',
      reports,
      eligible,
      hostOverride: input.hostOverride,
    };
  }
  // With no eligible reviewers no report can count, so a solo answer stays valid.
  const valid = reports < reportsNeededToInvalidate(eligible);
  return { valid, reason: valid ? null : 'reported', reports, eligible, hostOverride: null };
}
