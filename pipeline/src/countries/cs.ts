// Czechia: everything the pipeline knows about the country (BJ-431, docs/runbooks/add-a-country.md).
// Official sources first (ČSÚ, ČÚZK, the EU Publications Office, ESCO), Wikidata second, a few
// hand-made entries last (`hand-*.txt`). The choices are recorded in docs/OPEN-QUESTIONS.md
// OQ-220…OQ-229.
import type { CountryFileList, CountryWdList, FileSource, PipelineCountry } from '../country';
import { CITIES, COLOURS, DOG_BREEDS, SPORTS, WATERS_WORLD, labelsOf, taxaOf } from '../queries';

const LANG = 'cs';
const ORIGINAL = 'LicenseRef-Original';
const CC_BY = 'CC-BY-4.0';
const CC0 = 'CC0-1.0';
/** When the downloaded files were retrieved (research for BJ-431). */
const DOWNLOADED = '2026-12-11';
/** Czechia on Wikidata. */
const CZECHIA = 'Q213';
/** Endings of Czech adjectives: a head word ending so is not a noun ("Mořský", "Lesní"). */
const ADJECTIVE_ENDINGS = ['ý', 'á', 'é', 'í', 'ová'];

/** Animals, plants and fungi from the Czech Wikipedia (BJ-423 pattern). */
const taxa = (list: string, about: string, groups: readonly string[]): CountryWdList => ({
  list,
  about,
  query: taxaOf(LANG, groups),
  taxa: true,
  story: 'BJ-431',
});

const wd = (list: string, about: string, query: string): CountryWdList => ({
  list,
  about,
  query,
  story: 'BJ-431',
});

/** Sovereign states that exist today (no end date, not a historical country). */
const STATES = [
  'SELECT DISTINCT ?label WHERE {',
  ' ?i wdt:P31 wd:Q3624078; rdfs:label ?label.',
  ' FILTER NOT EXISTS { ?i wdt:P576 ?end }',
  ' FILTER NOT EXISTS { ?i wdt:P31 wd:Q3024240 }',
  ` FILTER(LANG(?label) = "${LANG}")`,
  '}',
].join('\n');

/** The capitals (P36) of those states. */
const CAPITALS = [
  'SELECT DISTINCT ?label WHERE {',
  ' ?i wdt:P31 wd:Q3624078; wdt:P36 ?cap.',
  ' FILTER NOT EXISTS { ?i wdt:P576 ?end }',
  ' FILTER NOT EXISTS { ?i wdt:P31 wd:Q3024240 }',
  ' ?cap rdfs:label ?label.',
  ` FILTER(LANG(?label) = "${LANG}")`,
  '}',
].join('\n');

// --- Downloaded files (`npm run file-lists -w @bokstavsjakt/pipeline -- cs --raw <dir>`) --------

/** A ČSÚ code list (číselník), exported as CSV; a row is valid today when it ends 9999-09-09. */
const czso = (code: number): Omit<FileSource, 'columns'> => ({
  kind: 'file',
  file: `czso/cis${code}.csv`,
  download: `https://apl.czso.cz/iSMS/do_cis_export?kodcis=${code}&typdat=0&cisjaz=203&format=2&separator=%2C`,
  format: 'csv',
  where: { admnepo: ['9999-09-09'] },
});
const czsoMeta = (code: number, name: string): CountryFileList['meta'] => ({
  source: `Český statistický úřad (ČSÚ), číselník ${code} „${name}“; CC BY 4.0 under the ČSÚ terms (https://csu.gov.cz/podminky_pro_vyuzivani_a_dalsi_zverejnovani_statistickych_udaju_csu); names filtered and de-duplicated (data upravena)`,
  licence: CC_BY,
  url: `https://apl.czso.cz/iSMS/cisdet.jsp?kodcis=${code}`,
  retrieved: DOWNLOADED,
});

/** ČÚZK Geonames (INSPIRE theme Geographical names), one GeoPackage. */
const geonames = (types: readonly string[]): FileSource => ({
  kind: 'file',
  file: 'cuzk-gn/GN.gpkg',
  download: 'https://openzu.cuzk.gov.cz/opendata/GN/GN.zip (GN.gpkg inside)',
  format: 'sqlite',
  table: 'NamedPlace',
  columns: ['name_spelling_text'],
  where: { localtype: types },
});
const geonamesMeta = (what: string): CountryFileList['meta'] => ({
  source: `ČÚZK, 2026: Geonames (INSPIRE Zeměpisná jména), ${what}; CC BY 4.0 under the ČÚZK conditions (https://cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-prostorovych-dat-CUZK.aspx); names filtered by type and de-duplicated`,
  licence: CC_BY,
  url: 'https://openzu.cuzk.gov.cz/opendata/GN/GN.zip',
  retrieved: DOWNLOADED,
});

/** ČÚZK's index of Czech exonyms (Jména světa, layer 316), the only layer that states CC BY 4.0. */
const exonyms = (objects: string): FileSource => ({
  kind: 'file',
  file: 'cuzk-jmena-sveta/layer316-features.json',
  download:
    'https://ags.cuzk.gov.cz/arcgis/rest/services/JmenaSveta/world/MapServer/316/query (attributes of every feature, saved as a JSON array)',
  format: 'json',
  columns: ['jmeno', 'variantni_jmeno'],
  where: { objekt: { pattern: objects } },
  split: '[;,]',
});
const exonymMeta = (what: string): CountryFileList['meta'] => ({
  source: `ČÚZK, Index českých exonym (Jména světa, Praha 2025), ${what}; CC BY 4.0 as stated on the layer; names filtered by object type and de-duplicated`,
  licence: CC_BY,
  url: 'https://ags.cuzk.gov.cz/arcgis/rest/services/JmenaSveta/world/MapServer/316',
  retrieved: DOWNLOADED,
});

/** The EU Publications Office authority tables, answered by its SPARQL endpoint. */
const EU_SPARQL = 'https://publications.europa.eu/webapi/rdf/sparql';

const ESCO_META: CountryFileList['meta'] = {
  source:
    'ESCO (European Skills, Competences, Qualifications and Occupations) v1.2.0, Czech occupation labels, © European Union. This service uses the ESCO classification of the European Commission; labels filtered (modified)',
  licence: CC_BY,
  url: 'https://esco.ec.europa.eu',
  retrieved: DOWNLOADED,
};

const fileLists: readonly CountryFileList[] = [
  {
    list: 'obce',
    about: 'obce a vojenské újezdy Česka',
    source: { ...czso(43), columns: ['text'] },
    meta: czsoMeta(43, 'Obec a vojenský újezd (CISOB)'),
    maxWords: 6,
  },
  {
    list: 'kraje',
    about: 'kraje Česka (úřední názvy)',
    source: {
      ...czso(100),
      columns: ['text'],
      where: { admnepo: ['9999-09-09'], text: { pattern: 'kraj|Praha' } },
    },
    meta: czsoMeta(100, 'Kraj (NUTS 3)'),
    maxWords: 6,
  },
  {
    list: 'kraje-kratce',
    about: 'kraje Česka bez obecného slova („Jihočeský“, „Vysočina“, „Praha“)',
    source: {
      ...czso(100),
      columns: ['text'],
      where: { admnepo: ['9999-09-09'], text: { pattern: 'kraj|Praha' } },
      replace: [
        [' kraj$', ''],
        ['^Kraj ', ''],
        ['^Hlavní město ', ''],
      ],
    },
    meta: czsoMeta(100, 'Kraj (NUTS 3)'),
  },
  {
    list: 'zeme-czso',
    about: 'země a území (krátké názvy)',
    source: { ...czso(86), columns: ['zkrtext'] },
    meta: czsoMeta(86, 'Číselník zemí (CZEM)'),
    maxWords: 6,
  },
  {
    list: 'gn-reky',
    about: 'řeky Česka',
    source: geonames(['Řeka', 'Vodní tok splavný']),
    meta: geonamesMeta('rivers'),
  },
  {
    list: 'gn-nadrze-jezera',
    about: 'vodní nádrže a jezera Česka',
    source: geonames(['Vodní nádrž', 'Jezero', 'Vodní plocha blíže neurčená']),
    meta: geonamesMeta('reservoirs and lakes'),
  },
  {
    list: 'gn-pohori',
    about: 'pohoří, vrchoviny, pahorkatiny a kotliny Česka',
    source: geonames([
      'Vrchovina',
      'Hornatina',
      'Pahorkatina',
      'Hřbet, hřeben',
      'Nížina',
      'Brázda, kotlina, pánev',
      'Planina, plošina',
      'Kras',
      'Brána, úval',
    ]),
    meta: geonamesMeta('mountain ranges, highlands and basins'),
  },
  {
    list: 'exonyma-sidla',
    about: 'česká jména měst světa (exonyma)',
    source: exonyms('sídlo|město|obec'),
    meta: exonymMeta('settlements'),
  },
  {
    list: 'exonyma-vodstvo',
    about: 'česká jména vod světa (exonyma)',
    source: exonyms('řeka|jezero|moře|záliv|průliv|vodní|tok|průplav|zátoka|oceán|vodopád|nádrž'),
    meta: exonymMeta('waters'),
  },
  {
    list: 'eu-zeme',
    about: 'země a území (tabulka Countries and territories, platné)',
    source: {
      kind: 'file',
      file: 'eu/country-nal-cs.tsv',
      download: `${EU_SPARQL} (query in pipeline/seed/cs/eu-zeme.rq)`,
      format: 'sparql-tsv',
      columns: ['label'],
      where: { status: { pattern: '/CURRENT$' } },
    },
    meta: {
      source:
        'EU Vocabularies, Countries and territories authority table (Publications Office of the European Union), Czech labels, status CURRENT, © European Union; reuse under Commission Decision 2011/833/EU, credited as CC BY 4.0 as for ESCO (BJ-414)',
      licence: CC_BY,
      url: 'https://op.europa.eu/en/web/eu-vocabularies/dataset/-/resource?uri=http://publications.europa.eu/resource/dataset/country',
      retrieved: DOWNLOADED,
    },
    maxWords: 6,
  },
  {
    list: 'eu-hlavni-mesta',
    about: 'hlavní města států (tabulka Place, role CAP_COU)',
    source: {
      kind: 'file',
      file: 'eu/capitals-nal-cs.tsv',
      download: `${EU_SPARQL} (query in pipeline/seed/cs/eu-hlavni-mesta.rq)`,
      format: 'sparql-tsv',
      columns: ['capital'],
    },
    meta: {
      source:
        'EU Vocabularies, Place authority table (Publications Office of the European Union), capitals of countries, Czech labels, © European Union, CC BY 4.0',
      licence: CC_BY,
      url: 'https://op.europa.eu/en/web/eu-vocabularies/dataset/-/resource?uri=http://publications.europa.eu/resource/dataset/place',
      retrieved: DOWNLOADED,
    },
    maxWords: 6,
  },
  {
    list: 'esco-povolani',
    about: 'povolání v češtině z ESCO',
    source: {
      kind: 'file',
      file: 'esco/esco-occupations-cs.json',
      download:
        'https://ec.europa.eu/esco/api/search?language=cs&type=occupation&full=true&selectedVersion=v1.2.0 (every page; uri, code and the Czech labels saved as a JSON array)',
      format: 'json',
      columns: ['preferredLabel', 'alternativeLabel'],
      split: '/',
      capitalise: true,
    },
    meta: ESCO_META,
    maxLength: 40,
  },
  {
    list: 'esco-povolani-hlavni-slovo',
    about: 'hlavní slovo víceslovných povolání ESCO („Učitel“ z „Učitel základní školy“)',
    source: {
      kind: 'derived',
      from: ['esco-povolani'],
      min: 3,
      // Plurals ("Operátoři", "Pracovníci") head a few labels too.
      notEndings: [...ADJECTIVE_ENDINGS, 'i'],
      // English words that head ESCO labels ("Business analytik", "Chief information officer",
      // "Outdoor instruktor"): no Czech occupations on their own.
      except: ['Business', 'Chief', 'Outdoor'],
    },
    meta: {
      ...ESCO_META,
      source: `${ESCO_META.source}; head words that head at least 3 labels, derived`,
    },
  },
  {
    list: 'zvirata-rodova-jmena',
    about: 'první slovo dvouslovných českých jmen živočichů („Kos“ z „Kos černý“)',
    source: {
      kind: 'derived',
      from: ['wd-savci', 'wd-ptaci', 'wd-ryby', 'wd-hmyz', 'wd-zvirata-ostatni'],
      min: 3,
      words: 2,
      notEndings: ADJECTIVE_ENDINGS,
    },
    meta: {
      source:
        'Wikidata (Czech Wikipedia titles of taxa), first word of two-word names, derived; CC0',
      licence: CC0,
      url: 'https://www.wikidata.org',
      retrieved: DOWNLOADED,
    },
  },
  {
    list: 'rostliny-rodova-jmena',
    about: 'první slovo dvouslovných českých jmen rostlin („Jabloň“ z „Jabloň domácí“)',
    source: {
      kind: 'derived',
      from: ['wd-rostliny'],
      min: 3,
      words: 2,
      notEndings: ADJECTIVE_ENDINGS,
    },
    meta: {
      source:
        'Wikidata (Czech Wikipedia titles of taxa), first word of two-word names, derived; CC0',
      licence: CC0,
      url: 'https://www.wikidata.org',
      retrieved: DOWNLOADED,
    },
  },
  {
    list: 'houby-rodova-jmena',
    about: 'první slovo dvouslovných českých jmen hub („Hřib“ z „Hřib smrkový“)',
    source: {
      kind: 'derived',
      from: ['wd-houby'],
      min: 3,
      words: 2,
      notEndings: ADJECTIVE_ENDINGS,
    },
    meta: {
      source:
        'Wikidata (Czech Wikipedia titles of taxa), first word of two-word names, derived; CC0',
      licence: CC0,
      url: 'https://www.wikidata.org',
      retrieved: DOWNLOADED,
    },
  },
];

export const country: PipelineCountry = {
  languageName: 'Czech',

  // Czech bundles (BJ-431). Shared type ids where the meaning is the same (`stad` = město, `djur`
  // = zvíře); `cesky-ort`, `kraj` and `ceske-hory` only Czechia has.
  inputs: {
    stad: [
      'obce',
      'exonyma-sidla',
      'eu-hlavni-mesta',
      'wd-hlavni-mesta',
      'wd-mesta-svet',
      'wd-velka-mesta-svet',
    ],
    'cesky-ort': ['obce'],
    kraj: ['kraje', 'kraje-kratce'],
    'ceske-hory': ['gn-pohori', 'wd-hory-cz'],
    land: ['zeme-czso', 'eu-zeme', 'wd-staty'],
    huvudstad: ['eu-hlavni-mesta', 'wd-hlavni-mesta'],
    vatten: [
      'gn-reky',
      'gn-nadrze-jezera',
      'exonyma-vodstvo',
      'wd-vody-svet',
      'wd-more-svet',
      'wd-reky-svet',
    ],
    djur: [
      'wd-savci',
      'wd-ptaci',
      'wd-ryby',
      'wd-hmyz',
      'wd-zvirata-ostatni',
      'zvirata-rodova-jmena',
      'wd-plemena-psu',
      'wd-plemena-kocek',
    ],
    fagel: ['wd-ptaci'],
    fisk: ['wd-ryby'],
    insekt: ['wd-hmyz'],
    vaxt: ['wd-rostliny', 'rostliny-rodova-jmena', 'wd-ovoce', 'hand-ovoce'],
    svamp: ['wd-houby', 'houby-rodova-jmena'],
    frukt: ['wd-ovoce', 'hand-ovoce'],
    fornamn: ['jmena-wikidata'],
    yrke: ['esco-povolani', 'esco-povolani-hlavni-slovo'],
    sport: ['wd-sporty'],
    farg: ['wd-barvy', 'hand-barvy'],
  },

  // First names: Wikidata bearer counts, at least 2 Czech or Czechoslovak bearers born since 1900
  // (OQ-222: the Ministry of the Interior's list states no licence and is not shipped).
  nameLists: [{ list: 'jmena-wikidata', min: 2, source: 'Wikidata, CC0' }],

  fileLists,

  // Recorded Wikidata lists (BJ-431): the world, breeds, sports, colours and species.
  wdLists: [
    wd(
      'wd-hory-cz',
      'hory, kopce a pohoří v Česku',
      labelsOf(LANG, ['Q8502', 'Q54050', 'Q46831'], { country: CZECHIA }),
    ),
    wd(
      'wd-vody-svet',
      'známá jezera, moře, zálivy, průlivy a oceány světa',
      labelsOf(LANG, WATERS_WORLD.slice(1), { minSitelinks: 30 }),
    ),
    wd(
      'wd-more-svet',
      'okrajová, přilehlá a vnitrozemská moře světa',
      // Marginal, adjacent and inland seas: the Baltic, Mediterranean and Black Sea are not
      // typed "sea" (Q165) in Wikidata.
      labelsOf(LANG, ['Q204894', 'Q1973404', 'Q2578218'], { minSitelinks: 30 }),
    ),
    wd(
      'wd-reky-svet',
      'známé řeky světa',
      labelsOf(LANG, WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
    ),
    wd(
      'wd-mesta-svet',
      'známá města světa',
      labelsOf(LANG, CITIES.slice(0, 1), { minSitelinks: 40 }),
    ),
    wd(
      'wd-velka-mesta-svet',
      'známá velkoměsta a města světa',
      labelsOf(LANG, CITIES.slice(1), { minSitelinks: 40 }),
    ),
    wd('wd-staty', 'suverénní státy', STATES),
    wd('wd-hlavni-mesta', 'hlavní města suverénních států', CAPITALS),
    wd('wd-plemena-psu', 'psí plemena', labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 })),
    wd('wd-plemena-kocek', 'kočičí plemena', labelsOf(LANG, ['Q43577'], { minSitelinks: 3 })),
    wd('wd-sporty', 'sporty', labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true })),
    wd('wd-barvy', 'barvy', labelsOf(LANG, COLOURS, { minSitelinks: 8, sub: true })),
    wd('wd-ovoce', 'ovoce', labelsOf(LANG, ['Q3314483', 'Q1364'], { minSitelinks: 10, sub: true })),
    taxa('wd-savci', 'savci', ['Q7377']),
    taxa('wd-ptaci', 'ptáci', ['Q5113']),
    // ray-finned fish, cartilaginous fish, cyclostomes (not lobe-finned fish: they include tetrapods)
    taxa('wd-ryby', 'ryby', ['Q127282', 'Q25371', 'Q500266']),
    taxa('wd-hmyz', 'hmyz', ['Q1390']),
    taxa('wd-zvirata-ostatni', 'plazi, obojživelníci, pavoukovci, měkkýši a korýši', [
      'Q10811',
      'Q10908',
      'Q1358',
      'Q25326',
      'Q25364',
    ]),
    taxa('wd-rostliny', 'rostliny', ['Q756']),
    taxa('wd-houby', 'houby', ['Q764']),
  ],

  // Optional `fetch-wikidata` step (OQ-4).
  wikidataClasses: {
    'cesky-ort': ['Q5153359'], // municipality of the Czech Republic
    kraj: ['Q38911'], // region of the Czech Republic
    land: ['Q6256'], // country
  },

  // Czech water, castle and hill labels often carry a generic word ("Vodní nádrž Mostiště").
  barePrefixes: ['Vodní nádrž', 'Přehrada', 'Jezero', 'Rybník', 'Zámek', 'Hrad', 'Tvrz'],

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/cs.json)',
      licence: ORIGINAL,
      migrations: [
        '20261213110000_bj_country_cs_register.sql',
        '20261213110300_bj_country_cs_register_2.sql',
        '20261213110400_bj_country_cs_register_3.sql',
      ],
    },
    library: {
      source: 'Kubi project (authored in packages/content/src/cs/categories.ts)',
      licence: ORIGINAL,
      migrations: ['20261213110200_bj_country_cs_library.sql'],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/cs/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261213110200_bj_country_cs_library.sql'],
    },
    profanity: {
      source:
        'LDNOOBW file cs (CC BY 4.0), the sexual, genital and slur terms (packages/content/profanity/cs.json); English list as for Sweden',
      licence: CC_BY,
      migrations: ['20261213110100_bj_country_cs_profanity.sql'],
    },
  },
};
