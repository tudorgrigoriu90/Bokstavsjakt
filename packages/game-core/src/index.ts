/** Rules version shared by client and server; bump when a rule in PRD §6 changes. */
export const RULES_VERSION = 1;

export { ERROR_CODES, GameCoreError } from './errors';
export type { ErrorCode } from './errors';
export {
  COUNTRIES,
  DEFAULT_LANGUAGE,
  LANGUAGE_CODE_PATTERN,
  LANGUAGE_CODES,
  getLanguage,
  isLanguageCode,
  parseCountryDefinition,
  parseLanguageDefinition,
  resolveLanguage,
} from './languages';
export type {
  CountryDefinition,
  CountryStore,
  CountryWeb,
  FirstLetterArticle,
  LanguageCode,
  LanguageDefinition,
  LanguageInput,
} from './languages';
export { isEuSummerTime, localDate, localDateString, utcOffsetMinutes } from './time';
export { alphabet, defaultPool, validatePool } from './alphabet';
export { normalize, normalizeKeepingArticle } from './normalize';
export { groupDuplicates, isSameAnswer, isToleratedTypo, TYPO_TOLERANCE_MIN_LENGTH } from './match';
export type { DuplicateGroup } from './match';
export {
  autoInvalidReason,
  isAnswerLengthValid,
  MAX_ANSWER_LENGTH,
  sanitizeAnswer,
  startsWithLetter,
  typedInOtherScript,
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
export {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  categoryNameKey,
  CHAT_MODES,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  defaultSettings,
  FREE_CUSTOM_CATEGORY_LIMIT,
  FREE_MAX_PLAYERS,
  isValidCategoryName,
  isValidPassword,
  LATE_JOIN_SCORES,
  ROOM_LANGUAGES,
  MAX_CATEGORIES,
  MAX_ROUNDS,
  MAX_SAVED_SETS,
  MIN_CATEGORIES,
  MIN_PLAYERS,
  MIN_ROUNDS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PRO_MAX_PLAYERS,
  REVIEW_TIMERS,
  TIME_PRESET_KEYS,
  TIME_PRESETS,
  validateSettings,
} from './settings';
export type {
  Category,
  ChatMode,
  LateJoinScore,
  RoomLanguage,
  ReviewTimer,
  RoomSettings,
  SettingsContext,
  SettingsErrorCode,
  SettingsValidation,
  TimePreset,
} from './settings';
export {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from './roomCode';
export { buildShareText, formatShareDate, SHARE_TITLE, shareSquare } from './share';
export type { ShareInput, ShareSquare } from './share';
