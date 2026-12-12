import { libraryFromRows, type CountryContent } from '../country';
import { CATEGORY_THEMES } from '../themes';
import { HU_DICTS, HU_ROWS, HU_THEME_NAMES } from './categories';
import { HU_SEASON_SOURCES } from './seasons';

/**
 * Hungary's content (BJ-439, BJ-440): the library in the order of the MVP themes, the seasons,
 * and no paid packs, Club drops or school packs at launch (OQ-70). Hungary defines one licence of
 * its own: lists taken from the text of Hungarian legislation, which Szjt. 1. § (4) (Act LXXVI of
 * 1999 on copyright) leaves outside copyright; they combine like CC0 and are credited with the act
 * or decree.
 */
export const content: CountryContent = {
  categories: libraryFromRows('hu', CATEGORY_THEMES, HU_ROWS, HU_DICTS),
  themeNames: HU_THEME_NAMES,
  seasons: HU_SEASON_SOURCES,
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Hungarian category library', retrieved: '2026-12-12' },
  licences: [
    {
      id: 'LicenseRef-HU-Legislation',
      name: 'Hungarian legislation, not protected by copyright (Szjt. 1. § (4))',
      url: 'https://njt.jog.gov.hu/jogszabaly/1999-76-00-00',
      attribution: null,
      mergesLike: 'CC0-1.0',
    },
  ],
};
