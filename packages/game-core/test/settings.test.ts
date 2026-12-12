import vectors from '../test-vectors/settings.json';
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  categoryNameKey,
  createSeededRng,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  defaultPool,
  defaultSettings,
  FREE_CUSTOM_CATEGORY_LIMIT,
  FREE_MAX_PLAYERS,
  generateRoomCode,
  isValidCategoryName,
  isValidPassword,
  isValidRoomCode,
  LATE_JOIN_SCORES,
  MAX_CATEGORIES,
  MAX_ROUNDS,
  MAX_SAVED_SETS,
  MIN_CATEGORIES,
  MIN_PLAYERS,
  MIN_ROUNDS,
  normalizeRoomCode,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PRO_MAX_PLAYERS,
  REVIEW_TIMERS,
  ROOM_LANGUAGES,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  CHAT_MODES,
  TIME_PRESET_KEYS,
  TIME_PRESETS,
  validateSettings,
  type RoomSettings,
  type SettingsContext,
} from '../src';

describe('settings vectors', () => {
  it('the first case holds DEFAULT_SETTINGS', () => {
    expect(vectors.cases[0]?.input.settings).toEqual(DEFAULT_SETTINGS);
  });

  it.each(vectors.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(
        validateSettings(
          input.settings as unknown as RoomSettings,
          input.context as SettingsContext,
        ),
      ).toEqual(expected);
    },
  );

  it.each(vectors.passwords.map((c) => [c.name, c.input, c.expected] as const))(
    'password: %s',
    (_name, input, expected) => {
      expect(isValidPassword(input)).toBe(expected);
    },
  );

  it.each(vectors.roomCodes.map((c) => [c.name, c.input, c.expected] as const))(
    'room code: %s',
    (_name, input, expected) => {
      expect(isValidRoomCode(input)).toBe(expected);
    },
  );
});

describe('defaults and limits', () => {
  it('match FR-020 and PRD §6', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      language: 'sv',
      maxPlayers: 10,
      rounds: 5,
      timePreset: 'normal',
      stopRule: 'all_filled',
      reviewTimer: 20,
      hostOverride: false,
      chatMode: 'phrases',
      soleSurvivorBonus: false,
      lateJoinScore: 'zero',
    });
    expect(DEFAULT_SETTINGS.letters).toEqual(defaultPool('sv'));
    expect(DEFAULT_SETTINGS.categories).toHaveLength(8);
    expect(DEFAULT_CATEGORIES.every((c) => !c.custom)).toBe(true);
    expect(TIME_PRESETS).toEqual({ snabb: 60, normal: 90, lugn: 120, mycket_lugn: 180 });
    expect(TIME_PRESET_KEYS).toEqual(['snabb', 'normal', 'lugn', 'mycket_lugn']);
    expect(REVIEW_TIMERS).toEqual([10, 20, 30, 0]);
    expect(CHAT_MODES).toEqual(['off', 'phrases', 'free']);
    expect(ROOM_LANGUAGES).toEqual(expect.arrayContaining(['sv', 'ro']));
    expect(LATE_JOIN_SCORES).toEqual(['zero', 'lowest']);
    expect([MIN_PLAYERS, FREE_MAX_PLAYERS, PRO_MAX_PLAYERS]).toEqual([2, 10, 50]);
    expect([MIN_ROUNDS, MAX_ROUNDS, MIN_CATEGORIES, MAX_CATEGORIES]).toEqual([1, 20, 3, 15]);
    expect([FREE_CUSTOM_CATEGORY_LIMIT, MAX_SAVED_SETS]).toEqual([3, 50]);
    expect([CATEGORY_NAME_MIN_LENGTH, CATEGORY_NAME_MAX_LENGTH]).toEqual([2, 30]);
    expect([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]).toEqual([4, 12]);
  });

  it('defaultSettings returns independent copies', () => {
    const a = defaultSettings();
    a.categories.splice(0, 1, { id: null, name: 'Ändrad', custom: true, dict: null });
    a.letters.pop();
    expect(defaultSettings().categories[0]?.name).toBe('Stad');
    expect(DEFAULT_SETTINGS.letters).toHaveLength(25);
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
  });
});

describe('category names', () => {
  it('keys are case-insensitive but keep Å/Ä/Ö distinct', () => {
    expect(categoryNameKey('  Svensk   STAD ')).toBe('svensk stad');
    expect(categoryNameKey('Ål')).not.toBe(categoryNameKey('Al'));
  });

  it.each<[unknown, boolean]>([
    ['Öl', true],
    ['Ö', false],
    [42, false],
    [' Öl', false],
  ])('isValidCategoryName(%p) = %p', (name, ok) => {
    expect(isValidCategoryName(name)).toBe(ok);
  });

  it('treats a missing password as valid', () => {
    expect(isValidPassword(undefined)).toBe(true);
  });
});

describe('room codes', () => {
  it('uses the 31-character unambiguous alphabet', () => {
    expect(ROOM_CODE_ALPHABET).toHaveLength(31);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(31);
    for (const c of '01OIL') expect(ROOM_CODE_ALPHABET).not.toContain(c);
    expect(ROOM_CODE_LENGTH).toBe(6);
  });

  it('generates valid, deterministic codes from an injected rng', () => {
    const rng = createSeededRng(5);
    const codes = Array.from({ length: 500 }, () => generateRoomCode(rng));
    for (const code of codes) expect(isValidRoomCode(code)).toBe(true);
    expect(generateRoomCode(createSeededRng(5))).toBe(codes[0]);
    expect(generateRoomCode(() => 0)).toBe('AAAAAA');
    expect(generateRoomCode(() => 30)).toBe('999999');
  });

  it.each([31, -1, 0.5])('rejects an rng result of %p', (v) => {
    expect(() => generateRoomCode(() => v)).toThrow(RangeError);
  });

  it('normalises typed input', () => {
    expect(normalizeRoomCode(' abc-234 ')).toBe('ABC234');
    expect(isValidRoomCode(normalizeRoomCode('abc 234'))).toBe(true);
  });
});
