import { libraryFromRows, type CountryContent } from '../country';
import { CATEGORY_THEMES } from '../themes';
import { CS_DICTS, CS_ROWS, CS_THEME_NAMES } from './categories';
import { CS_SEASON_SOURCES } from './seasons';

/**
 * Czechia's content (BJ-431, BJ-432): the library in the order of the MVP themes, the seasons,
 * and no paid packs, Club drops or school packs at launch (OQ-70). The dictionaries are the
 * bundles in `dictionaries/cs/`.
 */
export const content: CountryContent = {
  categories: libraryFromRows('cs', CATEGORY_THEMES, CS_ROWS, CS_DICTS),
  themeNames: CS_THEME_NAMES,
  seasons: CS_SEASON_SOURCES,
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Czech category library', retrieved: '2026-12-12' },
};
