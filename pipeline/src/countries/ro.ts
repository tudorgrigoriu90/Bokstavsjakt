// Romania: everything the pipeline knows about the country (BJ-425, docs/runbooks/add-a-country.md).
import type { CountryWdList, PipelineCountry } from '../country';
import {
  CITIES,
  COLOURS,
  DOG_BREEDS,
  SPORTS,
  WATERS_LOCAL,
  WATERS_WORLD,
  labelsOf,
  taxaOf,
} from '../queries';

const LANG = 'ro';
/** Romania on Wikidata. */
const ROMANIA = 'Q218';
const ORIGINAL = 'LicenseRef-Original';

/** Animals and plants from the Romanian Wikipedia (BJ-423). */
const taxa = (list: string, about: string, groups: readonly string[]): CountryWdList => ({
  list,
  about,
  query: taxaOf(LANG, groups),
  taxa: true,
  story: 'BJ-423',
});

export const country: PipelineCountry = {
  languageName: 'Romanian',

  // Romanian bundles (BJ-355) from `seed/ro/<name>.txt`. They reuse the Swedish type ids where the
  // meaning is the same (`stad` = oraș, `djur` = animal) and add `rumansk-ort` and `judet`.
  inputs: {
    stad: [
      'oras-lume',
      'rumansk-ort',
      'capitala',
      'wd-localitati',
      'wd-orase-lume',
      'wd-orase-mari-lume',
    ],
    'rumansk-ort': ['rumansk-ort', 'wd-localitati'],
    judet: ['judet'],
    land: ['tara'],
    huvudstad: ['capitala'],
    vatten: ['rau-lac', 'wd-ape-ro', 'wd-ape-lume', 'wd-rauri-lume'],
    djur: [
      'animal',
      'pasare',
      'peste',
      'insecta',
      'wd-rase-caini',
      'wd-animale',
      'wd-pasari',
      'wd-pesti',
      'wd-insecte',
    ],
    fagel: ['pasare', 'wd-pasari'],
    fisk: ['peste', 'wd-pesti'],
    insekt: ['insecta', 'wd-insecte'],
    vaxt: ['planta', 'copac', 'floare', 'fruct', 'leguma', 'condiment', 'wd-plante'],
    trad: ['copac'],
    blomma: ['floare'],
    svamp: ['ciuperca'],
    frukt: ['fruct'],
    gronsak: ['leguma'],
    krydda: ['condiment'],
    dryck: ['bautura'],
    fornamn: ['prenume', 'prenume-wikidata'],
    yrke: ['meserie', 'esco-meserie'],
    sport: ['sport', 'wd-sport'],
    klader: ['haina'],
    farg: ['culoare', 'wd-culori'],
    instrument: ['instrument'],
    fordon: ['vehicul'],
    kroppsdel: ['parte-corp'],
  },

  // First names from recorded bearer counts (BJ-408).
  nameLists: [{ list: 'prenume-wikidata', min: 2, source: 'Wikidata, CC0' }],

  // Recorded Wikidata lists (BJ-422, BJ-423).
  wdLists: [
    {
      list: 'wd-localitati',
      about: 'localități din România (municipii, orașe, comune, sate)',
      query: labelsOf(LANG, ['Q640364', 'Q16858213', 'Q659103', 'Q532'], { country: ROMANIA }),
    },
    {
      list: 'wd-ape-ro',
      about: 'râuri, lacuri și lacuri de acumulare din România',
      query: labelsOf(LANG, WATERS_LOCAL, { country: ROMANIA }),
    },
    {
      list: 'wd-ape-lume',
      about: 'lacuri, mări și oceane cunoscute din lume',
      // Split from the rivers: one query over all world waters times out for Romanian labels.
      query: labelsOf(LANG, WATERS_WORLD.slice(1), { minSitelinks: 30 }),
    },
    {
      list: 'wd-rauri-lume',
      about: 'râuri cunoscute din lume',
      query: labelsOf(LANG, WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
    },
    {
      list: 'wd-orase-lume',
      about: 'orașe cunoscute din lume',
      // Split in two: one query over all city classes times out for Romanian labels.
      query: labelsOf(LANG, CITIES.slice(0, 1), { minSitelinks: 40 }),
    },
    {
      list: 'wd-orase-mari-lume',
      about: 'orașe mari și târguri cunoscute din lume',
      query: labelsOf(LANG, CITIES.slice(1), { minSitelinks: 40 }),
    },
    {
      list: 'wd-rase-caini',
      about: 'rase de câini',
      query: labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 }),
    },
    {
      list: 'wd-sport',
      about: 'sporturi',
      query: labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true }),
    },
    {
      list: 'wd-culori',
      about: 'culori',
      query: labelsOf(LANG, COLOURS, { minSitelinks: 8, sub: true }),
    },
    taxa('wd-pasari', 'păsări', ['Q5113']),
    // ray-finned fish, cartilaginous fish, cyclostomes (not lobe-finned fish: they include tetrapods)
    taxa('wd-pesti', 'pești', ['Q127282', 'Q25371', 'Q500266']),
    taxa('wd-insecte', 'insecte', ['Q1390']),
    taxa('wd-animale', 'mamifere, reptile, amfibieni, arahnide, moluște și crustacee', [
      'Q7377',
      'Q10811',
      'Q10908',
      'Q1358',
      'Q25326',
      'Q25364',
    ]),
    taxa('wd-plante', 'plante', ['Q756']),
  ],

  // Optional `fetch-wikidata` step (OQ-4).
  wikidataClasses: {
    'rumansk-ort': ['Q640364', 'Q16858213'], // municipality of Romania, town in Romania
    judet: ['Q1776764'], // county of Romania
    land: ['Q6256'], // country
  },

  // Romanian water names often carry a generic word ("Lacul Sevan"); players write just "Sevan".
  barePrefixes: ['Lacul', 'Râul', 'Pârâul', 'Golful', 'Strâmtoarea'],

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/ro.json)',
      licence: ORIGINAL,
      migrations: [
        '20261209100000_bj_romanian_rooms.sql',
        '20261209130000_bj_daily_per_country.sql',
      ],
    },
    library: {
      source: 'Kubi project (authored in packages/content/src/ro/categories.ts)',
      licence: ORIGINAL,
      migrations: [
        '20261209120000_bj_romanian_library.sql',
        '20261209140000_bj_romanian_seasons.sql',
      ],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/ro/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261209140000_bj_romanian_seasons.sql'],
    },
    profanity: {
      source:
        'Kubi project (compact hand-curated lists, BJ-355: packages/content/profanity/ro.json; English list as for Sweden)',
      licence: ORIGINAL,
      migrations: ['20261203110000_bj_profanity.sql', '20261209110000_bj_romanian_profanity.sql'],
    },
  },
};
