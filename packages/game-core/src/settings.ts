import { validatePool } from './alphabet';
import type { LanguageCode } from './languages';
import { DEFAULT_LANGUAGE, getLanguage, isLanguageCode, LANGUAGE_CODES } from './languages';
import type { StopRule } from './stateMachine';
import { STOP_RULES } from './stateMachine';

// ---- Limits (PRD §6, §8.2, FR-020, FR-061, FR-062) -------------------------------------------

export const MIN_PLAYERS = 2;
export const FREE_MAX_PLAYERS = 6;
export const PRO_MAX_PLAYERS = 50;
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 20;
export const MIN_CATEGORIES = 3;
export const MAX_CATEGORIES = 15;
export const FREE_CUSTOM_CATEGORY_LIMIT = 1;
export const CATEGORY_NAME_MIN_LENGTH = 2;
export const CATEGORY_NAME_MAX_LENGTH = 30;
export const MAX_SAVED_SETS = 50;
export const PASSWORD_MIN_LENGTH = 4;
export const PASSWORD_MAX_LENGTH = 12;

/** Answering time per preset, in seconds (PRD §6.3). */
export const TIME_PRESETS = { snabb: 60, normal: 90, lugn: 120, mycket_lugn: 180 } as const;
export type TimePreset = keyof typeof TIME_PRESETS;
export const TIME_PRESET_KEYS = Object.keys(TIME_PRESETS) as TimePreset[];

/** Review time per category in seconds; 0 = "Värden går vidare" (the host advances). */
export const REVIEW_TIMERS = [10, 20, 30, 0] as const;
export type ReviewTimer = (typeof REVIEW_TIMERS)[number];

export const CHAT_MODES = ['off', 'phrases', 'free'] as const;
export type ChatMode = (typeof CHAT_MODES)[number];

export const LATE_JOIN_SCORES = ['zero', 'lowest'] as const;
export type LateJoinScore = (typeof LATE_JOIN_SCORES)[number];

// ---- Model (docs/API.md §2) ------------------------------------------------------------------

/**
 * Countries a room can be played in (docs/API.md `Lang`): the registry's list since protocol 22
 * (BJ-425). On the wire a code is any two lower-case letters, so a new country is no protocol
 * change; whether a code is known is decided here and by `public.languages` on the server.
 */
export const ROOM_LANGUAGES = LANGUAGE_CODES;
export type RoomLanguage = LanguageCode;

export interface Category {
  /** Library id ("klassiker.stad") or pack category id; null for a custom category. */
  id: string | null;
  /** 2–30 characters, shown as-is. */
  name: string;
  /** Typed by the host; counts toward the free limit of 3. */
  custom: boolean;
  /** Dictionary type for "✓ Känt ord", or null. */
  dict: string | null;
}

export interface RoomSettings {
  language: RoomLanguage;
  maxPlayers: number;
  rounds: number;
  timePreset: TimePreset;
  stopRule: StopRule;
  letters: string[];
  categories: Category[];
  reviewTimer: ReviewTimer;
  hostOverride: boolean;
  chatMode: ChatMode;
  soleSurvivorBonus: boolean;
  lateJoinScore: LateJoinScore;
}

/** The eight "Klassiker" (PRD §10.2); ids, names and dictionary types match packages/content (BJ-200). */
export const DEFAULT_CATEGORIES: readonly Category[] = Object.freeze([
  { id: 'klassiker.stad', name: 'Stad', custom: false, dict: 'stad' },
  { id: 'klassiker.land', name: 'Land', custom: false, dict: 'land' },
  { id: 'klassiker.flod-sjo', name: 'Flod eller sjö', custom: false, dict: 'vatten' },
  { id: 'klassiker.djur', name: 'Djur', custom: false, dict: 'djur' },
  { id: 'klassiker.vaxt', name: 'Växt', custom: false, dict: 'vaxt' },
  { id: 'klassiker.fornamn', name: 'Förnamn', custom: false, dict: 'fornamn' },
  { id: 'klassiker.yrke', name: 'Yrke', custom: false, dict: 'yrke' },
  { id: 'klassiker.sak', name: 'Sak', custom: false, dict: null },
]);

/** A fresh copy of the default room settings (FR-020, OQ-13). */
export function defaultSettings(language: RoomLanguage = DEFAULT_LANGUAGE): RoomSettings {
  return {
    language,
    maxPlayers: FREE_MAX_PLAYERS,
    rounds: 5,
    timePreset: 'normal',
    stopRule: 'all_filled',
    letters: [...getLanguage(language).defaultPool],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    reviewTimer: 20,
    hostOverride: false,
    chatMode: 'phrases',
    soleSurvivorBonus: false,
    lateJoinScore: 'zero',
  };
}

/** Default settings of the default country. Treat as read-only; use `defaultSettings()` for a copy. */
export const DEFAULT_SETTINGS: Readonly<RoomSettings> = Object.freeze(defaultSettings());

// ---- Validation ------------------------------------------------------------------------------

export type SettingsErrorCode =
  'invalid_settings' | 'pro_required' | 'custom_category_limit' | 'pack_required';

export type SettingsValidation =
  { ok: true } | { ok: false; code: SettingsErrorCode; path: string };

export interface SettingsContext {
  /** The host holds the Pro entitlement. */
  isPro: boolean;
  /** Pack ids the host owns. */
  ownedPacks: readonly string[];
  /** The host owns "Alla paket". */
  allPacks?: boolean;
  /** Category id → pack id for every pack category; library categories are absent. */
  categoryPacks?: Readonly<Record<string, string>>;
  /**
   * The largest room a free host may keep (default FREE_MAX_PLAYERS). Editing a room passes its
   * current size, so a room opened under an older, larger free limit keeps it (BJ-467).
   */
  freeMaxPlayers?: number;
}

const codePoints = (s: string): number => [...s].length;
const isIntIn = (n: unknown, min: number, max: number): boolean =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

/** Comparison key for "unique case-insensitively": NFC, collapsed whitespace, locale lower-case. */
export function categoryNameKey(name: string, language: LanguageCode = DEFAULT_LANGUAGE): string {
  return name
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLocaleLowerCase(getLanguage(language).locale);
}

/** A category name is 2–30 characters with no surrounding whitespace. Profanity is checked elsewhere. */
export function isValidCategoryName(name: unknown): boolean {
  return (
    typeof name === 'string' &&
    name === name.trim() &&
    isIntIn(codePoints(name), CATEGORY_NAME_MIN_LENGTH, CATEGORY_NAME_MAX_LENGTH)
  );
}

/** Room password rule: optional; when set, 4–12 characters (FR-020). */
export function isValidPassword(password: string | null | undefined): boolean {
  if (password === null || password === undefined) return true;
  return isIntIn(codePoints(password), PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH);
}

function checkCategories(
  categories: readonly Category[],
  language: LanguageCode,
  ctx: SettingsContext,
): SettingsValidation {
  const fail = (code: SettingsErrorCode, path: string): SettingsValidation => ({
    ok: false,
    code,
    path,
  });
  if (!isIntIn(categories.length, MIN_CATEGORIES, MAX_CATEGORIES)) {
    return fail('invalid_settings', 'categories');
  }
  const seen = new Set<string>();
  for (const [i, c] of categories.entries()) {
    const at = `categories.${i}`;
    if (!isValidCategoryName(c.name)) return fail('invalid_settings', `${at}.name`);
    const key = categoryNameKey(c.name, language);
    if (seen.has(key)) return fail('invalid_settings', `${at}.name`);
    seen.add(key);
    if (typeof c.custom !== 'boolean') return fail('invalid_settings', `${at}.custom`);
    const idOk = c.custom ? c.id === null : typeof c.id === 'string' && c.id.length > 0;
    if (!idOk) return fail('invalid_settings', `${at}.id`);
    if (c.dict !== null && (typeof c.dict !== 'string' || c.dict.length === 0)) {
      return fail('invalid_settings', `${at}.dict`);
    }
  }
  const customCount = categories.filter((c) => c.custom).length;
  if (!ctx.isPro && customCount > FREE_CUSTOM_CATEGORY_LIMIT) {
    return fail('custom_category_limit', 'categories');
  }
  if (ctx.allPacks !== true) {
    for (const [i, c] of categories.entries()) {
      const pack = c.id === null ? undefined : ctx.categoryPacks?.[c.id];
      if (pack !== undefined && !ctx.ownedPacks.includes(pack)) {
        return fail('pack_required', `categories.${i}`);
      }
    }
  }
  return { ok: true };
}

/**
 * Checks room settings against the rules and the host's entitlements (FR-020, FR-028, FR-061,
 * §8.2). Returns the first problem in field order with its API error code and field path:
 * `pro_required` for > 10 players without Pro, `custom_category_limit` for > 3 custom categories
 * without Pro, `pack_required` for a pack category the host does not own, else
 * `invalid_settings`. The shape itself is checked by the protocol schema.
 */
export function validateSettings(s: RoomSettings, ctx: SettingsContext): SettingsValidation {
  const fail = (code: SettingsErrorCode, path: string): SettingsValidation => ({
    ok: false,
    code,
    path,
  });
  if (!isLanguageCode(s.language)) return fail('invalid_settings', 'language');
  if (!isIntIn(s.maxPlayers, MIN_PLAYERS, PRO_MAX_PLAYERS)) {
    return fail('invalid_settings', 'maxPlayers');
  }
  if (s.maxPlayers > (ctx.freeMaxPlayers ?? FREE_MAX_PLAYERS) && !ctx.isPro) {
    return fail('pro_required', 'maxPlayers');
  }
  if (!isIntIn(s.rounds, MIN_ROUNDS, MAX_ROUNDS)) return fail('invalid_settings', 'rounds');
  if (!TIME_PRESET_KEYS.includes(s.timePreset)) return fail('invalid_settings', 'timePreset');
  if (!STOP_RULES.includes(s.stopRule)) return fail('invalid_settings', 'stopRule');
  if (validatePool(s.letters, s.language) !== null) return fail('invalid_settings', 'letters');
  const categories = checkCategories(s.categories, s.language, ctx);
  if (!categories.ok) return categories;
  if (!REVIEW_TIMERS.includes(s.reviewTimer)) return fail('invalid_settings', 'reviewTimer');
  if (typeof s.hostOverride !== 'boolean') return fail('invalid_settings', 'hostOverride');
  if (!CHAT_MODES.includes(s.chatMode)) return fail('invalid_settings', 'chatMode');
  if (typeof s.soleSurvivorBonus !== 'boolean') {
    return fail('invalid_settings', 'soleSurvivorBonus');
  }
  if (!LATE_JOIN_SCORES.includes(s.lateJoinScore)) return fail('invalid_settings', 'lateJoinScore');
  return { ok: true };
}
