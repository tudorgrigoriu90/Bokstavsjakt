// Sweden: everything the pipeline knows about the country (BJ-425, docs/runbooks/add-a-country.md).
import type { PipelineCountry } from '../country';
import {
  CITIES,
  COLOURS,
  DOG_BREEDS,
  SPORTS,
  WATERS_LOCAL,
  WATERS_WORLD,
  labelsOf,
} from '../queries';

const LANG = 'sv';
/** Sweden on Wikidata. */
const SWEDEN = 'Q34';
const ORIGINAL = 'LicenseRef-Original';

export const country: PipelineCountry = {
  languageName: 'Swedish',

  // Which seed lists (`seed/sv/<name>.txt`) make up each Swedish dictionary bundle. Broad types are
  // unions of narrower ones, so "Stad" accepts Swedish towns and capitals, "Djur" accepts birds.
  inputs: {
    stad: ['stad', 'svensk-ort', 'kommun', 'huvudstad', 'wd-tatort', 'wd-smaort', 'wd-stad-varld'],
    'svensk-ort': ['svensk-ort', 'kommun', 'wd-tatort', 'wd-smaort'],
    land: ['land'],
    huvudstad: ['huvudstad'],
    vatten: ['vatten', 'wd-vatten-se', 'wd-vatten-varld'],
    landskap: ['landskap'],
    lan: ['lan'],
    kommun: ['kommun'],
    djur: ['djur', 'fagel', 'fisk', 'insekt', 'hundras', 'dyntaxa-djur', 'wd-hundras'],
    hundras: ['hundras', 'wd-hundras'],
    fagel: ['fagel', 'dyntaxa-fagel'],
    fisk: ['fisk', 'dyntaxa-fisk'],
    insekt: ['insekt', 'dyntaxa-insekt'],
    vaxt: ['vaxt', 'trad', 'blomma', 'frukt', 'gronsak', 'bar', 'krydda', 'dyntaxa-vaxt'],
    trad: ['trad'],
    blomma: ['blomma'],
    svamp: ['svamp', 'dyntaxa-svamp'],
    frukt: ['frukt'],
    gronsak: ['gronsak'],
    bar: ['bar'],
    krydda: ['krydda'],
    matratt: ['matratt'],
    bakverk: ['bakverk'],
    dryck: ['dryck'],
    fornamn: ['fornamn', 'fornamn-scb', 'fornamn-wikidata'],
    yrke: ['yrke', 'esco-yrke'],
    sport: ['sport', 'wd-sport'],
    klader: ['klader'],
    farg: ['farg', 'wd-farg'],
    instrument: ['instrument'],
    fordon: ['fordon'],
    kroppsdel: ['kroppsdel'],
    sprak: ['sprak'],
    grundamne: ['grundamne'],
    'svensk-artist': ['svensk-artist'],
    'svenskt-lag': ['svenskt-lag'],
    religion: ['religion'],
    'svensk-monark': ['svensk-monark'],
    valuta: ['valuta'],
    'varldsdel-hav': ['varldsdel-hav'],
    'engelskt-djur': ['engelskt-djur'],
    'engelsk-farg': ['engelsk-farg'],
    'engelsk-mat': ['engelsk-mat'],
    'engelsk-kroppsdel': ['engelsk-kroppsdel'],
    'engelskt-yrke': ['engelskt-yrke'],
    'engelskt-kladesplagg': ['engelskt-kladesplagg'],
  },

  // First names from recorded bearer counts (BJ-408, BJ-419).
  nameLists: [
    { list: 'fornamn-scb', min: 100, source: 'SCB namnstatistik, CC0' },
    { list: 'fornamn-wikidata', min: 2, source: 'Wikidata, CC0' },
  ],

  // Recorded Wikidata lists (BJ-422).
  wdLists: [
    { list: 'wd-tatort', about: 'tätorter i Sverige', query: labelsOf(LANG, ['Q12813115']) },
    { list: 'wd-smaort', about: 'småorter i Sverige', query: labelsOf(LANG, ['Q14839548']) },
    {
      list: 'wd-vatten-se',
      about: 'sjöar, vattendrag och magasin i Sverige',
      query: labelsOf(LANG, WATERS_LOCAL, { country: SWEDEN, minSitelinks: 3 }),
    },
    {
      list: 'wd-vatten-varld',
      about: 'kända vatten i världen',
      query: labelsOf(LANG, WATERS_WORLD, { minSitelinks: 30 }),
    },
    {
      list: 'wd-stad-varld',
      about: 'kända städer i världen',
      query: labelsOf(LANG, CITIES, { minSitelinks: 40 }),
    },
    {
      list: 'wd-hundras',
      about: 'hundraser',
      query: labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 }),
    },
    {
      list: 'wd-sport',
      about: 'sporter',
      query: labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true }),
    },
    {
      list: 'wd-farg',
      about: 'färger',
      query: labelsOf(LANG, COLOURS, { minSitelinks: 8, sub: true }),
    },
  ],

  // Optional `fetch-wikidata` step (OQ-4): instance-of classes whose Swedish labels feed a dictionary.
  wikidataClasses: {
    kommun: ['Q127448'], // municipality of Sweden
    'svensk-ort': ['Q12813115'], // urban area in Sweden (tätort)
    land: ['Q6256'], // country
    grundamne: ['Q11344'], // chemical element
    sprak: ['Q34770'], // language (limited by sitelinks)
  },

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/sv.json)',
      licence: ORIGINAL,
      migrations: ['20261201120000_bj_rules.sql', '20261209130000_bj_daily_per_country.sql'],
    },
    library: {
      source:
        'Kubi project (authored in packages/content/src/sv/categories.ts; pack and Club drop categories in packs.ts and club.ts)',
      licence: ORIGINAL,
      migrations: [
        '20261202100000_bj_create_room.sql',
        '20261204120000_bj_packs.sql',
        '20261204210000_bj_seasons.sql',
        '20261210120000_bj_club_drops.sql',
      ],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/sv/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261204210000_bj_seasons.sql'],
    },
    profanity: {
      source:
        'Bokstavsjakt project (compact hand-curated lists, OQ-8: packages/content/profanity/sv.json and en.json)',
      licence: ORIGINAL,
      migrations: ['20261203110000_bj_profanity.sql'],
    },
  },
};
