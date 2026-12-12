import type { CountryContent } from '../country';
import type { LicenceDefinition } from '../licences';

/**
 * Terms of Polish public sources that have no SPDX licence (OQ-213). Each quotes the publisher's
 * own reuse sentence; none is relabelled as a Creative Commons licence.
 */
const PL_LICENCES: readonly LicenceDefinition[] = [
  {
    id: 'LicenseRef-GUGiK-PRNG',
    name: 'GUGiK, PRNG: "Dane są dostępne bezpłatnie i do dowolnego wykorzystania."',
    url: 'https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-nazw-geograficznych-prng/',
    attribution: 'Źródło: Państwowy Rejestr Nazw Geograficznych (PRNG), GUGiK',
    mergesLike: 'CC-BY-4.0',
  },
  {
    id: 'LicenseRef-GUS-TERYT',
    name: 'GUS: reuse allowed "pod warunkiem, że będzie podane ich źródło" (source must be named)',
    url: 'https://stat.gov.pl/copyright',
    attribution: 'Źródło: Główny Urząd Statystyczny, rejestr TERYT',
    mergesLike: 'CC-BY-4.0',
  },
  {
    id: 'LicenseRef-PL-Legislation',
    name: 'Polish normative act, not protected by copyright (ustawa o prawie autorskim i prawach pokrewnych, art. 4 pkt 1)',
    url: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU19940240083',
    attribution: null,
    mergesLike: 'CC0-1.0',
  },
];

/**
 * Poland's content (BJ-427): the dictionaries' licences. The library, the seasons and the
 * defaults follow in BJ-428; no paid packs, Club drops or school packs at launch (OQ-70).
 */
export const content: CountryContent = {
  categories: [],
  themeNames: {},
  seasons: [],
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Polish category library', retrieved: '2026-12-12' },
  licences: PL_LICENCES,
};
