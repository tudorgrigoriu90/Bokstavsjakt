import { libraryFromRows, type CountryContent } from '../country';
import { CATEGORY_THEMES } from '../themes';
import { EL_DICTS, EL_ROWS, EL_THEME_NAMES } from './categories';
import { EL_SEASON_SOURCES } from './seasons';

/**
 * Greece's content (BJ-435, BJ-436): the library in the order of the MVP themes, the seasons, and
 * no paid packs, Club drops or school packs at launch (OQ-70). The licence of ELSTAT's data is
 * defined here: its re-use terms are no Creative Commons licence (coordinator decision 1).
 */
export const content: CountryContent = {
  categories: libraryFromRows('el', CATEGORY_THEMES, EL_ROWS, EL_DICTS),
  themeNames: EL_THEME_NAMES,
  seasons: EL_SEASON_SOURCES,
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Greek category library', retrieved: '2026-12-12' },
  licences: [
    {
      id: 'LicenseRef-ELSTAT',
      name: 'ELSTAT copyright and re-use policy',
      url: 'https://www.statistics.gr/el/pneumatika-diakaiomata-kai-epanachresimopoiese-stoicheion',
      attribution:
        'Source: Hellenic Statistical Authority (ELSTAT). The data were modified by the Kubi project; ELSTAT bears no responsibility for the modified data.',
      mergesLike: 'CC-BY-4.0',
    },
  ],
};
