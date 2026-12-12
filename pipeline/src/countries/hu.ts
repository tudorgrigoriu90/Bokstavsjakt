// Hungary: everything the pipeline knows about the country (BJ-439, docs/runbooks/add-a-country.md).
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
import { HU_IMPORTS } from './hu-sources';

const LANG = 'hu';
/** Hungary on Wikidata. */
const HUNGARY = 'Q28';
const ORIGINAL = 'LicenseRef-Original';

/** Animals, plants and fungi from the Hungarian Wikipedia. */
const taxa = (list: string, about: string, groups: readonly string[]): CountryWdList => ({
  list,
  about,
  query: taxaOf(LANG, groups),
  taxa: true,
  story: 'BJ-439',
});

/** mammals, reptiles (birds included by descent), amphibians, arachnids, molluscs, crustaceans */
const ANIMAL_GROUPS = ['Q7377', 'Q10811', 'Q10908', 'Q1358', 'Q25326', 'Q25364'];

const wd = (list: string, about: string, query: string): CountryWdList => ({
  list,
  about,
  query,
  story: 'BJ-439',
});

export const country: PipelineCountry = {
  languageName: 'Hungarian',

  // Official lists first (the first-names decree, the KSH gazetteer and FEOR-08, two laws), ESCO,
  // Wikidata as plan B, English Wiktionary for everyday words (OQ-242…OQ-246). Boys' and girls'
  // names are two dictionaries of their own ("Ország, város, fiú, lány"), and together `fornamn`.
  inputs: {
    stad: ['telepules', 'wd-varosok-vilag', 'wd-nagyvarosok-vilag', 'wd-fovarosok'],
    'ungersk-ort': ['telepules'],
    varmegye: ['varmegye'],
    land: ['wd-orszagok'],
    huvudstad: ['wd-fovarosok'],
    vatten: ['viz-torveny', 'wd-vizek-hu', 'wd-patakok-hu', 'wd-vizek-vilag', 'wd-folyok-vilag'],
    djur: [
      'allat-alapszo',
      'wd-haziallat',
      'wikt-emlos',
      'wikt-madar',
      'wikt-hal',
      'wikt-rovar',
      'wikt-hullo',
      'wikt-keteltu',
      'vedett-emlos',
      'vedett-madar',
      'vedett-hal',
      'vedett-rovar',
      'vedett-egyeb-allat',
      'wd-kutyafajtak',
      'wd-allatok',
      'wd-allatok-zarojeles',
      'wd-madarak',
      'wd-halak',
      'wd-rovarok',
    ],
    fagel: ['wikt-madar', 'vedett-madar', 'wd-madarak'],
    fisk: ['wikt-hal', 'vedett-hal', 'wd-halak'],
    insekt: ['wikt-rovar', 'vedett-rovar', 'wd-rovarok'],
    vaxt: [
      'noveny-alapszo',
      'wikt-gyumolcs',
      'wikt-zoldseg',
      'wikt-fa',
      'wikt-virag',
      'vedett-noveny',
      'wd-novenyek',
    ],
    trad: ['wikt-fa'],
    blomma: ['wikt-virag'],
    svamp: ['gomba-alapszo', 'wd-gombak'],
    frukt: ['wikt-gyumolcs', 'wd-gyumolcs'],
    gronsak: ['wikt-zoldseg', 'wd-zoldseg'],
    krydda: ['wikt-fuszer', 'wd-fuszer'],
    dryck: ['wikt-ital', 'wd-ital'],
    pojknamn: ['fiu'],
    flicknamn: ['lany'],
    fornamn: ['fiu', 'lany'],
    yrke: ['feor-munkakor', 'esco-foglalkozas', 'wikt-foglalkozas'],
    sport: ['wikt-sport', 'wd-sportag'],
    klader: ['wikt-ruha', 'wd-ruha'],
    farg: ['wikt-szin', 'wd-szinek'],
    instrument: ['wikt-hangszer', 'wd-hangszer'],
    fordon: ['wikt-jarmu', 'wd-jarmu'],
    kroppsdel: ['wikt-testresz', 'wd-testresz'],
  },

  // The official list of first names has no bearer counts: it is imported whole (HU_IMPORTS).
  nameLists: [],

  // Recorded Wikidata lists (CC0), the BJ-422/423 pattern with Hungarian labels.
  wdLists: [
    wd(
      'wd-vizek-hu',
      'folyók, tavak és tározók Magyarországon',
      labelsOf(LANG, WATERS_LOCAL, { country: HUNGARY }),
    ),
    wd(
      'wd-patakok-hu',
      'patakok és vízfolyások Magyarországon',
      // stream, watercourse, brook
      labelsOf(LANG, ['Q47521', 'Q355304', 'Q63565252'], { country: HUNGARY }),
    ),
    wd(
      'wd-vizek-vilag',
      'ismert tavak, tengerek és óceánok',
      labelsOf(LANG, WATERS_WORLD.slice(1), { minSitelinks: 30 }),
    ),
    wd(
      'wd-folyok-vilag',
      'ismert folyók a világban',
      labelsOf(LANG, WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
    ),
    wd(
      'wd-varosok-vilag',
      'ismert városok a világban',
      labelsOf(LANG, CITIES.slice(0, 1), { minSitelinks: 40 }),
    ),
    wd(
      'wd-nagyvarosok-vilag',
      'nagyvárosok és városok a világban',
      labelsOf(LANG, CITIES.slice(1), { minSitelinks: 40 }),
    ),
    wd(
      'wd-orszagok',
      'független államok (names and other names of today’s sovereign states)',
      // The official country list of the Földrajzinév-bizottság states no licence and is not
      // shipped (OQ-243); today's sovereign states with their labels and aliases instead.
      [
        'SELECT DISTINCT ?label WHERE {',
        ' ?i wdt:P31 wd:Q3624078.',
        ' FILTER NOT EXISTS { ?i wdt:P576 ?end }',
        ' { ?i rdfs:label ?label } UNION { ?i skos:altLabel ?label }',
        ' FILTER(LANG(?label) = "hu")',
        '}',
      ].join('\n'),
    ),
    wd(
      'wd-fovarosok',
      'független államok fővárosai',
      [
        'SELECT DISTINCT ?label WHERE {',
        ' ?c wdt:P31 wd:Q3624078; wdt:P36 ?i.',
        ' FILTER NOT EXISTS { ?c wdt:P576 ?end }',
        ' ?i rdfs:label ?label.',
        ' FILTER(LANG(?label) = "hu")',
        '}',
      ].join('\n'),
    ),
    wd('wd-kutyafajtak', 'kutyafajták', labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 })),
    wd('wd-sportag', 'sportágak', labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true })),
    wd('wd-szinek', 'színek', labelsOf(LANG, COLOURS, { minSitelinks: 8, sub: true })),
    wd(
      'wd-haziallat',
      'háziállatok (domesticated, farm and pet animals)',
      // domesticated animal, livestock, pet, poultry
      labelsOf(LANG, ['Q622852', 'Q103459', 'Q39201', 'Q57814795'], {
        minSitelinks: 10,
        sub: true,
      }),
    ),
    // Everyday classes: small and partly noisy, so only together with the Wiktionary lists.
    wd(
      'wd-gyumolcs',
      'gyümölcsök',
      labelsOf(LANG, ['Q3314483', 'Q1364'], { minSitelinks: 10, sub: true }),
    ),
    wd(
      'wd-zoldseg',
      'zöldségek',
      labelsOf(LANG, ['Q11004', 'Q20136'], { minSitelinks: 10, sub: true }),
    ),
    wd(
      'wd-fuszer',
      'fűszerek',
      labelsOf(LANG, ['Q42527', 'Q207123', 'Q2596997'], { minSitelinks: 10, sub: true }),
    ),
    wd(
      'wd-ital',
      'italok',
      labelsOf(LANG, ['Q40050', 'Q154', 'Q2647467'], { minSitelinks: 10, sub: true }),
    ),
    wd(
      'wd-ruha',
      'ruhadarabok',
      labelsOf(LANG, ['Q11460', 'Q1065579', 'Q22676', 'Q80151'], { minSitelinks: 8, sub: true }),
    ),
    wd(
      'wd-testresz',
      'testrészek',
      labelsOf(LANG, ['Q4936952', 'Q712378', 'Q24060765', 'Q9165'], {
        minSitelinks: 30,
        sub: true,
      }),
    ),
    wd(
      'wd-hangszer',
      'hangszerek',
      labelsOf(
        LANG,
        ['Q34379', 'Q1798603', 'Q17172850', 'Q173453', 'Q133163', 'Q180744', 'Q1327500'],
        { minSitelinks: 8, sub: true },
      ),
    ),
    wd(
      'wd-jarmu',
      'járművek',
      labelsOf(LANG, ['Q42889', 'Q752870', 'Q1420', 'Q11446', 'Q11436', 'Q870'], {
        minSitelinks: 15,
        sub: true,
      }),
    ),
    taxa('wd-madarak', 'madarak', ['Q5113']),
    // ray-finned fish, cartilaginous fish, cyclostomes (not lobe-finned fish: they include tetrapods)
    taxa('wd-halak', 'halak', ['Q127282', 'Q25371', 'Q500266']),
    taxa('wd-rovarok', 'rovarok', ['Q1390']),
    taxa(
      'wd-allatok',
      'emlősök, hüllők, kétéltűek, pókszabásúak, puhatestűek és rákok',
      ANIMAL_GROUPS,
    ),
    {
      list: 'wd-allatok-zarojeles',
      about: 'állatok, amelyek szócikkének címe zárójeles (Tigris (állat), Zebra (állat))',
      // taxaOf drops titles with a disambiguation; here they are the point (the bracket is
      // removed when the list is written), so everyday animals such as tigris and hangya come in.
      query: taxaOf(LANG, ANIMAL_GROUPS)
        .replace('!CONTAINS(STR(?label), "(")', 'CONTAINS(STR(?label), "(")')
        .replace(' VALUES ?g {', ' VALUES ?g { wd:Q1390 wd:Q5113'),
      taxa: true,
      story: 'BJ-439',
    },
    taxa('wd-novenyek', 'növények', ['Q756']),
    taxa('wd-gombak', 'gombák', ['Q764']),
  ],

  // Optional `fetch-wikidata` step (OQ-4).
  wikidataClasses: {
    land: ['Q6256'], // country
  },

  // Seed lists from official files and APIs (`npm run source-import`), BJ-439.
  sourceImports: HU_IMPORTS,

  // Hungarian adjectives end in -i, -s, -a and -e, like Latin species names ("Magyar
  // nőszirom" is no Latin name): only the Latin endings that no Hungarian word has.
  latinNameEndings: ['us', 'um', 'ae', 'ensis', 'oides', 'ops', 'ix', 'ex'],

  // Folding takes away the accents that make Hungarian words ("gyor" for Győr): bots and lists show
  // the original spelling, as for Greek (OQ-204, OQ-246).
  displayForms: true,

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/hu.json)',
      licence: ORIGINAL,
      migrations: [
        '20261213130000_bj_country_hu_register.sql',
        '20261213130300_bj_country_hu_register_2.sql',
        '20261213130400_bj_country_hu_register_3.sql',
      ],
    },
    library: {
      source: 'Kubi project (authored in packages/content/src/hu/categories.ts)',
      licence: ORIGINAL,
      migrations: ['20261213130200_bj_country_hu_library.sql'],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/hu/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261213130200_bj_country_hu_library.sql'],
    },
    profanity: {
      source:
        'LDNOOBW “List of Dirty, Naughty, Obscene, and Otherwise Bad Words”, file hu, converted by BJ-439 (packages/content/profanity/hu.json, OQ-247); the English list applies too',
      licence: 'CC-BY-4.0',
      migrations: ['20261213130100_bj_country_hu_profanity.sql'],
    },
  },
};
