import type { CountryContent } from '../country';
import { CATEGORY_THEMES } from '../themes';
import { SV_CATEGORIES } from './categories';
import { SV_CLUB_DROP_SOURCES } from './club';
import { SV_PACK_SOURCES } from './packs';
import { SV_SCHOOL_PACK_SOURCES } from './school';
import { SV_SEASON_SOURCES } from './seasons';

/** Sweden's content (the first market). */
export const content: CountryContent = {
  categories: SV_CATEGORIES,
  themeNames: Object.fromEntries(CATEGORY_THEMES.map((t) => [t.id, t.name.sv])),
  seasons: SV_SEASON_SOURCES,
  packs: SV_PACK_SOURCES,
  clubDrops: SV_CLUB_DROP_SOURCES,
  schoolPacks: SV_SCHOOL_PACK_SOURCES,
  library: { title: 'Swedish category library', retrieved: '2026-12-01' },
};
