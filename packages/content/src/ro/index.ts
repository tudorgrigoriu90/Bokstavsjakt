import { libraryFromRows, type CountryContent } from '../country';
import { CATEGORY_THEMES } from '../themes';
import { RO_DICTS, RO_ROWS, RO_THEME_NAMES } from './categories';
import { RO_SEASON_SOURCES } from './seasons';

/**
 * Romania's content (BJ-290, BJ-355, BJ-357): the library in the order of the MVP themes, the
 * seasons, and no paid packs, Club drops (OQ-78) or school packs at launch (OQ-70).
 */
export const content: CountryContent = {
  categories: libraryFromRows('ro', CATEGORY_THEMES, RO_ROWS, RO_DICTS),
  themeNames: RO_THEME_NAMES,
  seasons: RO_SEASON_SOURCES,
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Romanian category library', retrieved: '2026-12-03' },
};
