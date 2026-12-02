import type { Dictionary } from './types';

/** English copy. Must have exactly the keys of `sv.ts` (enforced by the `Dictionary` type). */
export const en: Dictionary = {
  common: {
    back: 'Back',
    close: 'Close',
    cancel: 'Cancel',
    ok: 'OK',
    save: 'Save',
    retry: 'Try again',
    loading: 'Loading …',
    next: 'Next',
    done: 'Done',
    players: { one: '{count} player', other: '{count} players' },
    points: { one: '{count} point', other: '{count} points' },
    seconds: { one: '{count} second', other: '{count} seconds' },
  },
  a11y: {
    letter: 'The letter {letter}',
    avatar: 'Avatar of {name}',
  },
  home: {
    tagline: 'The name-a-thing word game – with friends',
  },
  settings: {
    language: 'Language',
    languageSv: 'Svenska',
    languageEn: 'English',
  },
};
