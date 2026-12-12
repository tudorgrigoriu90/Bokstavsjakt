import type { CountryContent } from '../country';

/**
 * Greece's content (BJ-435): no library or seasons yet (BJ-436), no paid packs, Club drops or
 * school packs at launch (OQ-70). The licence of ELSTAT's data is defined here: its re-use terms
 * are no Creative Commons licence (coordinator decision 1).
 */
export const content: CountryContent = {
  categories: [],
  themeNames: {},
  seasons: [],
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
