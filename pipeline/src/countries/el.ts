// Greece: everything the pipeline knows about the country (BJ-434…BJ-437,
// docs/runbooks/add-a-country.md). Sources and decisions: research dossier of BJ-435 and
// docs/OPEN-QUESTIONS.md OQ-230…OQ-239. Official lists first (ELSTAT, Eurostat, EU Publications
// Office, ESCO), Wikidata as plan B, Greek Wiktionary for everyday words.
import type { CountryWdList, CountryWiktList, PipelineCountry } from '../country';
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

const LANG = 'el';
/** Greece on Wikidata. */
const GREECE = 'Q41';
const ORIGINAL = 'LicenseRef-Original';
const STORY = 'BJ-435';

/** Animals and plants: titles of Greek Wikipedia articles about species and genera. */
const taxa = (list: string, about: string, groups: readonly string[]): CountryWdList => ({
  list,
  about,
  query: taxaOf(LANG, groups),
  taxa: true,
  story: STORY,
});

/** Members of a topic category "<Θέμα> (νέα ελληνικά)" of the Greek Wiktionary. */
const wikt = (list: string, about: string, topic: string): CountryWiktList => ({
  list,
  about,
  category: `Κατηγορία:${topic} (νέα ελληνικά)`,
});

export const country: PipelineCountry = {
  languageName: 'Greek',

  // Greek bundles from `seed/el/<list>.txt`. Shared type ids where the meaning is the same
  // (`stad` = πόλη, `djur` = ζώο); `ellinikos-topos` (a town or village in Greece, like Romania's
  // `rumansk-ort`), `nomos` (regional unit) and `fagito` (food, the eighth default category) are
  // Greek. No vehicles list: no source was found (OQ-233).
  inputs: {
    stad: [
      'elstat-oikismoi-200',
      'elstat-oikismoi-dimotika',
      'wd-oikismoi',
      'wd-protevouses',
      'wd-poleis-kosmos',
      'wd-megales-poleis-kosmos',
    ],
    'ellinikos-topos': ['elstat-oikismoi-200', 'elstat-oikismoi-dimotika', 'wd-oikismoi'],
    nomos: ['nuts-nomoi'],
    nisi: ['wd-nisia'],
    land: ['eu-chores'],
    huvudstad: ['wd-protevouses'],
    vatten: ['wd-nera-ellada', 'wd-potamoi-kosmos', 'wd-limnes-thalasses-kosmos'],
    djur: [
      'wd-zoa',
      'wd-poulia',
      'wd-psaria',
      'wd-entoma',
      'wd-ratses-skylon',
      'wikt-zoa',
      'wikt-ptina',
      'wikt-psaria',
      'wikt-entoma',
      'wikt-thilastika',
    ],
    fagel: ['wd-poulia', 'wikt-ptina'],
    fisk: ['wd-psaria', 'wikt-psaria'],
    insekt: ['wd-entoma', 'wikt-entoma'],
    vaxt: [
      'wd-fyta',
      'wikt-fyta',
      'wikt-dentra',
      'wikt-louloudia',
      'wikt-frouta',
      'wikt-lachanika',
    ],
    trad: ['wikt-dentra'],
    blomma: ['wikt-louloudia'],
    frukt: ['wikt-frouta', 'wikt-xiroi-karpoi'],
    gronsak: ['wikt-lachanika', 'wikt-ospria'],
    krydda: ['wikt-bacharika', 'wikt-votana'],
    fagito: ['wikt-trofima'],
    dryck: ['wikt-pota'],
    fornamn: ['onomata-wikidata'],
    yrke: ['esco-epaggelmata', 'wikt-epaggelmata'],
    sport: ['wd-athlimata'],
    klader: ['wikt-endymasia'],
    farg: ['wikt-chromata', 'wd-chromata'],
    instrument: ['wikt-mousika-organa'],
    kroppsdel: ['wikt-anthropino-soma'],
  },

  // First names from recorded bearer counts: Wikidata given names of Greek citizens with at least
  // 3 bearers (coordinator decision 11; no official open statistics exist).
  nameLists: [{ list: 'onomata-wikidata', min: 3, source: 'Wikidata, CC0' }],
  nameScript: 'Greek',
  // Wikidata and Wiktionary labels in Latin script ("Walcourt" under el) are not Greek answers.
  labelScript: 'Greek',

  // Recorded Wikidata lists (plan B where no official list exists).
  wdLists: [
    {
      list: 'wd-oikismoi',
      about: 'οικισμοί, χωριά, κωμοπόλεις και πόλεις της Ελλάδας',
      // human settlement, community of Greece, village, …, town, city, big city
      query: labelsOf(
        LANG,
        [
          'Q486972',
          'Q111904027',
          'Q532',
          'Q12876091',
          'Q1985797',
          'Q1349648',
          'Q3957',
          'Q515',
          'Q1549591',
          'Q117871604',
        ],
        { country: GREECE },
      ),
      story: STORY,
    },
    {
      list: 'wd-nera-ellada',
      about: 'ποτάμια, λίμνες και τεχνητές λίμνες της Ελλάδας',
      query: labelsOf(LANG, WATERS_LOCAL, { country: GREECE }),
      story: STORY,
    },
    {
      list: 'wd-potamoi-kosmos',
      about: 'γνωστά ποτάμια του κόσμου',
      query: labelsOf(LANG, WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
      story: STORY,
    },
    {
      list: 'wd-limnes-thalasses-kosmos',
      about: 'γνωστές λίμνες, θάλασσες και ωκεανοί του κόσμου',
      query: labelsOf(LANG, WATERS_WORLD.slice(1), { minSitelinks: 30 }),
      story: STORY,
    },
    {
      list: 'wd-poleis-kosmos',
      about: 'γνωστές πόλεις του κόσμου',
      query: labelsOf(LANG, CITIES.slice(0, 1), { minSitelinks: 40 }),
      story: STORY,
    },
    {
      list: 'wd-megales-poleis-kosmos',
      about: 'μεγάλες πόλεις και κωμοπόλεις του κόσμου',
      query: labelsOf(LANG, CITIES.slice(1), { minSitelinks: 40 }),
      story: STORY,
    },
    {
      list: 'wd-protevouses',
      about: 'πρωτεύουσες κυρίαρχων κρατών',
      // capital (P36) of a sovereign state (Q3624078)
      query: [
        'SELECT DISTINCT ?label WHERE {',
        ' ?k wdt:P31 wd:Q3624078; wdt:P36 ?i.',
        ' ?i rdfs:label ?label.',
        ` FILTER(LANG(?label) = "${LANG}")`,
        '}',
      ].join('\n'),
      story: STORY,
    },
    {
      list: 'wd-nisia',
      about: 'νησιά και νησίδες της Ελλάδας',
      // island, islet
      query: labelsOf(LANG, ['Q23442', 'Q207524'], { country: GREECE, minSitelinks: 5 }),
      story: STORY,
    },
    {
      list: 'wd-ratses-skylon',
      about: 'ράτσες σκύλων',
      query: labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 }),
      story: STORY,
    },
    {
      list: 'wd-athlimata',
      about: 'αθλήματα',
      query: labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true }),
      story: STORY,
    },
    {
      list: 'wd-chromata',
      about: 'χρώματα',
      query: labelsOf(LANG, COLOURS, { minSitelinks: 8, sub: true }),
      story: STORY,
    },
    // Coordinator decision 7: birds from Wikidata only (the IOC list is CC BY 3.0).
    taxa('wd-poulia', 'πουλιά', ['Q5113']),
    // ray-finned fish, cartilaginous fish, cyclostomes
    taxa('wd-psaria', 'ψάρια', ['Q127282', 'Q25371', 'Q500266']),
    taxa('wd-entoma', 'έντομα', ['Q1390']),
    taxa('wd-zoa', 'θηλαστικά, ερπετά, αμφίβια, αραχνοειδή, μαλάκια και καρκινοειδή', [
      'Q7377',
      'Q10811',
      'Q10908',
      'Q1358',
      'Q25326',
      'Q25364',
    ]),
    taxa('wd-fyta', 'φυτά', ['Q756']),
  ],

  // Everyday words: Greek Wiktionary topic categories (coordinator decision 2; CC BY-SA 4.0).
  wiktLists: [
    wikt('wikt-zoa', 'ζώα', 'Ζώα'),
    wikt('wikt-ptina', 'πτηνά', 'Πτηνά'),
    wikt('wikt-psaria', 'ψάρια', 'Ψάρια'),
    wikt('wikt-entoma', 'έντομα', 'Έντομα'),
    wikt('wikt-thilastika', 'θηλαστικά', 'Θηλαστικά'),
    wikt('wikt-fyta', 'φυτά', 'Φυτά'),
    wikt('wikt-dentra', 'δέντρα', 'Δέντρα'),
    wikt('wikt-louloudia', 'λουλούδια', 'Λουλούδια'),
    wikt('wikt-frouta', 'φρούτα', 'Φρούτα'),
    wikt('wikt-xiroi-karpoi', 'ξηροί καρποί', 'Ξηροί καρποί'),
    wikt('wikt-lachanika', 'λαχανικά', 'Λαχανικά'),
    wikt('wikt-ospria', 'όσπρια', 'Όσπρια'),
    wikt('wikt-bacharika', 'μπαχαρικά', 'Μπαχαρικά'),
    wikt('wikt-votana', 'βότανα', 'Βότανα'),
    wikt('wikt-trofima', 'τρόφιμα και φαγητά', 'Τρόφιμα'),
    wikt('wikt-pota', 'ποτά', 'Ποτά'),
    wikt('wikt-epaggelmata', 'επαγγέλματα', 'Επαγγέλματα'),
    wikt('wikt-endymasia', 'ενδυμασία', 'Ενδυμασία'),
    wikt('wikt-chromata', 'χρώματα', 'Χρώματα'),
    wikt('wikt-mousika-organa', 'μουσικά όργανα', 'Μουσικά όργανα'),
    wikt('wikt-anthropino-soma', 'ανθρώπινο σώμα', 'Ανθρώπινο σώμα'),
    // Candidates for the Greek profanity list (coordinator decision 12, OQ-234), with the
    // dialect sub-categories: a vulgar word stays vulgar in a nickname.
    { ...wikt('wikt-chydaiologies', 'χυδαιολογίες', 'Χυδαιολογίες'), depth: 1, use: 'profanity' },
    {
      ...wikt('wikt-yvristikoi-oroi', 'υβριστικοί όροι', 'Υβριστικοί όροι'),
      depth: 1,
      use: 'profanity',
    },
  ],

  // The official files are extracted by the scripts kept in seed/el/scripts (no command of the
  // pipeline downloads them).
  regenerateNotes: [
    'The ELSTAT, Eurostat, EU Vocabularies and ESCO lists are extracted by the scripts in [`pipeline/seed/el/scripts`](../../../pipeline/seed/el/scripts) from downloaded files kept outside the repository, in a working folder `<dir>` with `raw/` and `lists/_intermediate/`. Download into `<dir>/raw`: `elstat/mitroo_oikismon_2026.xls` (ELSTAT SKA01 register, statistics.gr) and `elstat/MON_PLI_DHM_OIKISN_2021.xlsx` (2021 census), `eurostat/NUTS2021-NUTS2024.xlsx`, `eu-vocabularies/countries-skos.rdf` (EU Vocabularies "Country" table), and `wikidata/wd-oikismoi-gr.json` (Greek Wikidata place labels that confirm the demotic forms); the URLs are in the header of each list. Then run `node pipeline/seed/el/scripts/esco-fetch.mjs <dir>` (ESCO API, network), `python -I pipeline/seed/el/scripts/elstat-extract.py <dir>` (needs xlrd and openpyxl), `python -I pipeline/seed/el/scripts/nuts-extract.py <dir>`, `python -I pipeline/seed/el/scripts/euvoc-extract.py <dir>` and `node pipeline/seed/el/scripts/build-lists.mjs <dir>`.',
    'build-lists writes `<dir>/lists`; copy the entries (the header of the seed file stays) of `elstat-oikismoi-pop200.txt` to `elstat-oikismoi-200.txt`, `elstat-oikismoi-dimotiki-epivevaiomena.txt` to `elstat-oikismoi-dimotika.txt`, and `eu-chores.txt`, `nuts-nomoi.txt` and `esco-epaggelmata.txt` to the files of the same name. On 2026-12-12 the Wiktionary API answered HTTP 429, so the Wiktionary lists were walked from the API responses saved on 2026-12-11 (`npm run wikt-lists -w @bokstavsjakt/pipeline -- el --replay <dir>/raw/wiktionary 2026-12-11`); without `--replay` the command records them live.',
  ],

  // packages/content/profanity/el.json is built from the two lists above (src/profanity.ts).
  profanityPolicy:
    'Built by the rule in pipeline/src/profanity.ts from the Greek Wiktionary categories Χυδαιολογίες and Υβριστικοί όροι (with their dialect sub-categories): single words only, whole-word matches; a word that is also an entry of a Greek dictionary (an animal, a place) is left out so it stays a valid answer. Each term is written with and without accents and with ς or σ at the end (profanity skeletons keep them, OQ-203). Machine-selected: to be curated by a native speaker (OQ-234). The English list applies too.',

  // Everyday words in the vulgar categories that players and the quick phrases use (OQ-234).
  profanityAllow: {
    βιάσου: 'hurry up (imperative of βιάζομαι); the quick phrase "Βιάσου!" (BJ-437)',
  },

  // Optional `fetch-wikidata` step (OQ-4): not used for Greece; the recorded lists cover it.
  wikidataClasses: {},

  // Labels that are administrative units, not places a player writes ("Δημοτική Κοινότητα Άρτας").
  skipPrefixes: [
    'Δημοτική Κοινότητα',
    'Τοπική Κοινότητα',
    'Δημοτική Ενότητα',
    'Δήμος',
    'Κοινότητα',
  ],
  // Water and island names often carry a generic word ("Λίμνη Πρεσπών"); players also write the
  // bare name.
  barePrefixes: ['Λίμνη', 'Ποταμός', 'Νήσος'],

  // Bots show "Βόλος", not the comparison form "βολοσ" (OQ-204).
  displayForms: true,

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/el.json)',
      licence: ORIGINAL,
      migrations: [
        '20261213120000_bj_country_el_register.sql',
        '20261213120200_bj_country_el_register_2.sql',
        '20261213120400_bj_country_el_register_3.sql',
      ],
    },
    library: {
      source: 'Kubi project (authored in packages/content/src/el/categories.ts)',
      licence: ORIGINAL,
      migrations: ['20261213120300_bj_country_el_library.sql'],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/el/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261213120300_bj_country_el_library.sql'],
    },
    profanity: {
      source:
        'Greek Wiktionary contributors, categories "Χυδαιολογίες" and "Υβριστικοί όροι" (selected terms, packages/content/profanity/el.json); English list as for Sweden',
      licence: 'CC-BY-SA-4.0',
      migrations: [
        '20261213120100_bj_country_el_profanity.sql',
        '20261213120500_bj_country_el_profanity_2.sql',
      ],
    },
  },
};
