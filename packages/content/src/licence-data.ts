import { AVATARS } from './avatars';
import { CONTENT_LANGS, countryContent } from './countries';
import { KUBI_POSES } from './kubi';
import { dictionaryLicenceEntries } from './dictionaries';
import {
  licenceLabel,
  needsObligations,
  withLicenceTerms,
  type BundleMeta,
  type LicenceEntry,
} from './licences';
import { QUICK_PHRASES } from './phrases';
import { PROFANITY_LISTS } from './profanity';
import { SOUND_IDS } from './sounds';

/** Hand-maintained entries for assets that are not generated content bundles. */
const MANUAL_ENTRIES: readonly LicenceEntry[] = [
  {
    id: 'font.rubik',
    kind: 'font',
    title: 'Rubik (headings, letter reveal, buttons)',
    source: 'Hubert & Fischer, Google Fonts',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/rubik',
    retrieved: '2026-12-01',
    count: null,
    status: 'shipped',
    obligations: 'Bundled unmodified; the OFL text ships with the font files.',
  },
  {
    id: 'font.nunito-sans',
    kind: 'font',
    title: 'Nunito Sans (UI text)',
    source: 'Vernon Adams, Jacques Le Bailly, Manvel Shmavonyan, Alexei Vanyashin; Google Fonts',
    licence: 'OFL-1.1',
    url: 'https://github.com/googlefonts/NunitoSans',
    retrieved: '2026-12-01',
    count: null,
    status: 'shipped',
    obligations: 'Bundled unmodified; the OFL text ships with the font files.',
  },
  {
    id: 'avatars.folkkonst',
    kind: 'avatar',
    title: 'Folkkonst avatar set',
    source: 'Kubi project (original SVG artwork in packages/content/src/avatars.ts)',
    licence: 'LicenseRef-Original',
    url: null,
    retrieved: '2026-12-02',
    count: AVATARS.length,
    status: 'shipped',
  },
  {
    id: 'mascot.kubi',
    kind: 'avatar',
    title: 'Kubi, the letter cube (mascot, letter reveal and app icon)',
    source:
      'Kubi project (original SVG artwork in packages/content/src/kubi.ts; app icons rendered by packages/content/scripts/gen-kubi-icons.ts)',
    licence: 'LicenseRef-Original',
    url: null,
    retrieved: '2026-12-05',
    count: KUBI_POSES.length,
    status: 'shipped',
  },
  {
    id: 'sounds.effects',
    kind: 'sound',
    title: 'Sound effects (letter reveal, STOPP, podium, tick, success)',
    source:
      'Kubi project (synthesised by packages/content/src/sounds.ts into packages/content/sounds/*.wav)',
    // Original work, dedicated to the public domain so the app's CC0-only sound rule (LEG-5) holds.
    licence: 'CC0-1.0',
    url: null,
    retrieved: '2026-12-03',
    count: SOUND_IDS.length,
    // Bundled by the app (SOUND_FILES in app/src/lib/feedback.ts, BJ-333).
    status: 'shipped',
  },
];

/** Project-authored game content bundles. */
/** What was changed in a list from an outside source, by language (default: a hand-picked subset). */
const PROFANITY_CHANGES: Readonly<Record<string, string>> = {
  // BJ-435: built by a rule from Wiktionary (CC BY-SA 4.0).
  el: 'terms selected by a rule and written in matching form',
  // BJ-439: the LDNOOBW "hu" list (CC BY 4.0), converted by rule.
  hu: 'converted to skeleton terms with match modes',
};

const CONTENT_ENTRIES: readonly LicenceEntry[] = [
  ...CONTENT_LANGS.map((lang): LicenceEntry => {
    const { categories, library } = countryContent(lang);
    return {
      id: `content.${lang}.categories`,
      kind: 'content',
      title: library.title,
      source: `Kubi project (authored in packages/content/src/${lang}/categories.ts)`,
      licence: 'LicenseRef-Original',
      url: null,
      retrieved: library.retrieved,
      count: categories.length,
      status: 'shipped',
    };
  }),
  {
    id: 'content.quick-phrases',
    kind: 'content',
    title: 'Quick chat phrases (sv, en)',
    source: 'Kubi project (authored in packages/content/src/phrases.ts)',
    licence: 'LicenseRef-Original',
    url: null,
    retrieved: '2026-12-02',
    count: QUICK_PHRASES.length,
    status: 'shipped',
  },
  ...Object.values(PROFANITY_LISTS).map((list): LicenceEntry => ({
    id: `content.profanity.${list.lang}`,
    kind: 'content',
    title: `Profanity term list (${list.lang})`,
    ...list.meta,
    ...(needsObligations(list.meta.licence)
      ? { obligations: profanityCredit(list.lang, list.meta) }
      : {}),
    status: 'shipped',
  })),
];

/**
 * The credit a list from an outside source asks for: a hand-picked subset (BJ-431: LDNOOBW cs,
 * CC BY 4.0), a list built by a rule from Wiktionary (BJ-435: el, CC BY-SA 4.0) or a converted
 * list (BJ-439: LDNOOBW hu, CC BY 4.0).
 */
function profanityCredit(lang: string, meta: BundleMeta): string {
  const changed = PROFANITY_CHANGES[lang] ?? 'a subset of the terms, written in folded form';
  return `Credit: ${[meta.source, meta.url].filter((x) => x !== null).join(', ')}, licensed ${licenceLabel(meta.licence)}. Changed: ${changed}.`;
}

/** Every licence entry the app's licence screen and `docs/LICENSES.md` show. */
export const LICENCE_ENTRIES: readonly LicenceEntry[] = [
  ...MANUAL_ENTRIES,
  ...CONTENT_ENTRIES,
  ...CONTENT_LANGS.flatMap((lang) => dictionaryLicenceEntries(lang)),
].map((entry) => withLicenceTerms(entry));
