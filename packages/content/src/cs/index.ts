import type { CountryContent } from '../country';

/**
 * Czechia's content (BJ-431). The dictionaries are the bundles in `dictionaries/cs/`; the library
 * and the seasonal sets follow in BJ-432. No paid packs, Club drops or school packs at launch
 * (OQ-70).
 */
export const content: CountryContent = {
  categories: [],
  themeNames: {},
  seasons: [],
  packs: [],
  clubDrops: [],
  schoolPacks: [],
  library: { title: 'Czech category library', retrieved: '2026-12-12' },
};
