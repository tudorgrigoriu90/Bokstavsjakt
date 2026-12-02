/** Rules version shared by client and server; bump when a rule in PRD §6 changes. */
export const RULES_VERSION = 1;

export { ERROR_CODES, GameCoreError } from './errors';
export type { ErrorCode } from './errors';
export { LANGUAGE_CODES, getLanguage, parseLanguageDefinition, resolveLanguage } from './languages';
export type { LanguageCode, LanguageDefinition, LanguageInput } from './languages';
export { alphabet, defaultPool, validatePool } from './alphabet';
export { normalize } from './normalize';
export {
  groupDuplicates,
  isSameAnswer,
  osaDistance,
  TYPO_TOLERANCE_MAX_DISTANCE,
  TYPO_TOLERANCE_MIN_LENGTH,
} from './match';
export type { DuplicateGroup } from './match';
export {
  autoInvalidReason,
  isAnswerLengthValid,
  MAX_ANSWER_LENGTH,
  sanitizeAnswer,
  startsWithLetter,
} from './answer';
export type { AutoInvalidReason } from './answer';
export { createCryptoRng, createSeededRng, drawLetter } from './letterDraw';
export type { LetterDraw, RandomInt } from './letterDraw';
export { decideValidity, reportsNeededToInvalidate } from './validity';
export type { AutoInvalid, InvalidReason, ValidityDecision, ValidityInput } from './validity';
export {
  POINTS_SHARED,
  POINTS_SOLE_SURVIVOR,
  POINTS_UNIQUE,
  rankPlayers,
  scoreCategory,
  sumRows,
} from './scoring';
export type {
  CategoryAnswer,
  CategoryScore,
  RankedPlayer,
  RankInput,
  ScoringOptions,
} from './scoring';
export {
  canPressStop,
  GRACE_PERIOD_MS,
  IDLE_CLOSE_MS,
  nextState,
  ROOM_EVENTS,
  ROOM_STATES,
  STOP_RULES,
} from './stateMachine';
export type {
  RoomEvent,
  RoomState,
  StopRule,
  TransitionContext,
  TransitionError,
  TransitionResult,
} from './stateMachine';
