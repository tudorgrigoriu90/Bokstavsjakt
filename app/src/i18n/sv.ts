/**
 * Swedish copy: the default language and the typed source of all i18n keys (FR-160, §9.4).
 * "du"-form, short sentences, warm tone, Swedish words ("Rum", not "Lobby").
 *
 * - Interpolation: `{name}` placeholders, filled by `t(key, { name })`.
 * - Plurals: an object `{ one, other }`, read with `t(key, { count })` (`{count}` is available).
 * - Group keys per screen/feature: `home.*`, `lobby.*`, `common.*`, `errors.*`.
 */
export const sv = {
  common: {
    back: 'Tillbaka',
    close: 'Stäng',
    cancel: 'Avbryt',
    ok: 'OK',
    save: 'Spara',
    retry: 'Försök igen',
    loading: 'Laddar …',
    next: 'Nästa',
    done: 'Klar',
    players: { one: '{count} spelare', other: '{count} spelare' },
    points: { one: '{count} poäng', other: '{count} poäng' },
    seconds: { one: '{count} sekund', other: '{count} sekunder' },
  },
  a11y: {
    letter: 'Bokstaven {letter}',
    avatar: 'Avatar för {name}',
  },
  home: {
    tagline: 'Stad, land, flod – med kompisarna',
  },
  about: {
    title: 'Om appen',
    version: 'Bokstavsjakt {version} ({build})',
    privacy: 'Integritetspolicy',
    terms: 'Villkor',
    licenses: 'Licenser',
    contact: 'Kontakt: {email}',
    contactA11y: 'Skicka e-post till {email}',
    howToPlay: 'Så spelar du',
    opensInBrowser: '{label}, öppnas i webbläsaren',
    openFailed: 'Det gick inte att öppna länken.',
    licensesIntro: 'Allt innehåll i appen och var det kommer ifrån.',
    licenseLine: 'Licens: {licence}',
    sourceLine: 'Källa: {source}',
    planned: 'Kommer snart',
    licenseKind: {
      font: 'Typsnitt',
      avatar: 'Figurer',
      sound: 'Ljud',
      content: 'Spelinnehåll',
      dictionary: 'Ordlistor',
      software: 'Programvara',
    },
  },
  settings: {
    language: 'Språk',
    languageSv: 'Svenska',
    languageEn: 'English',
  },
} as const;
