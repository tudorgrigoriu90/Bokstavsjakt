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
  about: {
    title: 'About',
    version: 'Bokstavsjakt {version} ({build})',
    privacy: 'Privacy policy',
    terms: 'Terms',
    licenses: 'Licences',
    contact: 'Contact: {email}',
    contactA11y: 'Send an e-mail to {email}',
    howToPlay: 'How to play',
    opensInBrowser: '{label}, opens in the browser',
    openFailed: "The link couldn't be opened.",
    licensesIntro: 'All content in the app and where it comes from.',
    licenseLine: 'Licence: {licence}',
    sourceLine: 'Source: {source}',
    planned: 'Coming soon',
    licenseKind: {
      font: 'Fonts',
      avatar: 'Avatars',
      sound: 'Sounds',
      content: 'Game content',
      dictionary: 'Dictionaries',
      software: 'Software',
    },
  },
  settings: {
    language: 'Language',
    languageSv: 'Svenska',
    languageEn: 'English',
  },
};
