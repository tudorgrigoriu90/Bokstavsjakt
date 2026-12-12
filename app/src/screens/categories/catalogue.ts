import {
  CATEGORY_THEMES,
  getCategoryLibrary,
  getPacks,
  getSeasonalSets,
  isSeasonalAvailable,
  liveClubDrops,
  ownsPack,
  randomCategories,
  seasonName,
  type ContentLabel,
  type ContentLang,
  labelIn,
  type ThemeId,
} from '@bokstavsjakt/content';
import { LANGUAGES } from '../../i18n/languages';
import { getLanguage, MAX_CATEGORIES, normalize, type Category } from '@bokstavsjakt/game-core';

import type { Entitlements } from '../../stores/entitlements';
import { COUNTRY_THEME, countryLabel, DEFAULT_GAME_LANGUAGE } from '@/countries';

/** A category the picker can offer: a library, pack or seasonal category. */
export interface PickerItem {
  id: string;
  name: ContentLabel;
  dict: string | null;
}

export type GroupKind = 'theme' | 'pack' | 'club' | 'season';

/** One section of the library list (a theme, a pack, a monthly Club drop or a seasonal set). */
export interface PickerGroup {
  /** `theme:<id>`, `pack:<id>`, `club:<id>` or `season:<id>`. */
  key: string;
  kind: GroupKind;
  title: ContentLabel;
  description: ContentLabel | null;
  items: readonly PickerItem[];
  /** Not usable by this host: pack or Club drop not owned, or season closed without Pro. */
  locked: boolean;
  /** Seasonal window as "d/m" strings, for the locked note. */
  window: { from: string; to: string } | null;
}

/** Filter chips above the list: every theme plus packs and seasons. */
export type GroupFilter = ThemeId | 'packs' | 'seasons' | null;

/** "Slumpa" draws from these themes (docs/design/04). */
export const RANDOM_THEMES: readonly ThemeId[] = ['klassiker', 'sverige'];

/** Size of a fresh random selection (FR-060). */
export const DEFAULT_RANDOM_SIZE = 8;

/** The "country" theme is about the room's country, titled with its registry name (BJ-425). */
function themeTitle(id: ThemeId, name: ContentLabel, lang: ContentLang): ContentLabel {
  return id === COUNTRY_THEME ? countryLabel(getLanguage(lang)) : name;
}

const dm = (md: { month: number; day: number }) => `${md.day}/${md.month}`;

/**
 * The library as the picker shows it (FR-060, FR-063, FR-064): MVP themes, then the category
 * packs (locked unless owned, Pro alone unlocks none), then the live Club drops (BJ-341), then
 * the seasonal sets (open in season,
 * always for Pro). Lock state only mirrors `get_entitlements`; the server enforces it.
 */
export function pickerGroups(
  entitlements: Pick<Entitlements, 'pro' | 'packs' | 'allPacks'>,
  now: Date,
  /** `flags.seasonalOverride` (BJ-331): every season is open, as on the server. */
  seasonalOverride = false,
  /** The room's language: each country has its own library, packs and seasons (OQ-70). */
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
  /** `flags.schoolPacks` (BJ-371): the Skola theme is hidden at launch (OQ-86). */
  schoolPacks = false,
): PickerGroup[] {
  const library = getCategoryLibrary(lang);
  const shown = CATEGORY_THEMES.filter(
    (t) => t.phase === 'mvp' || (schoolPacks && t.id === 'skola'),
  );
  const themes: PickerGroup[] = shown.map((t) => ({
    key: `theme:${t.id}`,
    kind: 'theme',
    title: themeTitle(t.id, t.name, lang),
    description: null,
    items: library.filter((c) => c.theme === t.id),
    locked: false,
    window: null,
  }));
  const packs: PickerGroup[] = getPacks(lang).map((p) => ({
    key: `pack:${p.id}`,
    kind: 'pack',
    title: p.name,
    description: p.description,
    items: p.categories,
    locked: !ownsPack(p.id, entitlements),
    window: null,
  }));
  // Monthly Club drops (BJ-341): only once live; owned ones come in `packs` from get_entitlements.
  const drops: PickerGroup[] = liveClubDrops(lang, now).map((d) => ({
    key: `club:${d.id}`,
    kind: 'club',
    title: d.name,
    description: d.description,
    items: d.categories,
    locked: !ownsPack(d.id, entitlements),
    window: null,
  }));
  const seasons: PickerGroup[] = getSeasonalSets(lang).map((s) => ({
    key: `season:${s.id}`,
    kind: 'season',
    // A holiday keeps its country's name in another country's UI language (BJ-459).
    title: { ...Object.fromEntries(LANGUAGES.map((l) => [l, seasonName(s, l)])), en: s.name.en },
    description: s.description,
    items: s.categories,
    locked: !seasonalOverride && !isSeasonalAvailable(s, now, entitlements),
    window: { from: dm(s.window.from), to: dm(s.window.to) },
  }));
  return [...themes, ...packs, ...drops, ...seasons];
}

/**
 * The groups without locked Club drops. Used while the `club` flag is off: Club cannot be bought
 * yet, so a non-member is not shown what it contains. A drop the player owns stays.
 */
export function withoutClubPreviews(groups: readonly PickerGroup[]): PickerGroup[] {
  return groups.filter((g) => g.kind !== 'club' || !g.locked);
}

function matchesFilter(group: PickerGroup, filter: GroupFilter): boolean {
  if (filter === null) return true;
  if (filter === 'packs') return group.kind === 'pack' || group.kind === 'club';
  if (filter === 'seasons') return group.kind === 'season';
  return group.key === `theme:${filter}`;
}

/**
 * Narrows the groups to a filter chip and a search query. The search compares game-core
 * `normalize` forms, so case, spacing and accents like é do not matter but å, ä and ö stay
 * distinct letters (PRD §6.5); Romanian folds its diacritics (OQ-69). Every language's name
 * matches. Groups without hits disappear.
 */
export function filterGroups(
  groups: readonly PickerGroup[],
  query: string,
  filter: GroupFilter,
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): PickerGroup[] {
  const q = normalize(query, lang);
  const matches = (label: ContentLabel) =>
    [label.en, label.sv, label.ro].some(
      (name) => name !== undefined && normalize(name, lang).includes(q),
    );
  return groups
    .filter((g) => matchesFilter(g, filter))
    .map((g) =>
      q === ''
        ? g
        : {
            ...g,
            items: g.items.filter((c) => matches(c.name)),
          },
    )
    .filter((g) => g.items.length > 0);
}

/** The room category for a library/pack/seasonal item (rooms store the room-language name). */
export function toRoomCategory(
  item: PickerItem,
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): Category {
  return { id: item.id, name: labelIn(item.name, lang), custom: false, dict: item.dict };
}

/** Every offered item by id, to show the UI-language name of a selected library category. */
export function itemIndex(groups: readonly PickerGroup[]): ReadonlyMap<string, PickerItem> {
  return new Map(groups.flatMap((g) => g.items.map((i) => [i.id, i] as const)));
}

/** Ids of every category in a locked group (packs not owned, closed seasons without Pro). */
export function lockedIds(groups: readonly PickerGroup[]): ReadonlySet<string> {
  return new Set(groups.filter((g) => g.locked).flatMap((g) => g.items.map((i) => i.id)));
}

/**
 * "Slumpa" (FR-060, docs/design/04): replaces the non-custom selection with random categories
 * from Klassiker + Sverige, keeping the current size (8 when fewer than 3 are selected) and every
 * custom category.
 */
export function shuffleSelection(
  selected: readonly Category[],
  rng: () => number,
  lang: ContentLang = DEFAULT_GAME_LANGUAGE,
): Category[] {
  const custom = selected.filter((c) => c.custom);
  const size = selected.length >= 3 ? selected.length : DEFAULT_RANDOM_SIZE;
  const poolSize = getCategoryLibrary(lang).filter((c) => RANDOM_THEMES.includes(c.theme)).length;
  const n = Math.max(0, Math.min(size - custom.length, poolSize, MAX_CATEGORIES - custom.length));
  const picked = randomCategories(n, rng, { themes: RANDOM_THEMES, lang }).map((c) =>
    toRoomCategory(c, lang),
  );
  return [...picked, ...custom];
}

/** Moves the element at `from` by `delta` places; out-of-range moves return the same list. */
export function moveBy<T>(list: readonly T[], from: number, delta: number): T[] {
  const to = from + delta;
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Splits items into rows of two for the 2-column checkbox grid. */
export function pairs<T>(items: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return rows;
}
