// Poland: everything the pipeline knows about the country (BJ-427, docs/runbooks/add-a-country.md).
// Official registers first (GUS TERYT, GUGiK PRNG, KSNG, PESEL, KZiS, the Ministry of Agriculture's
// fish names, ESCO), Wikidata as plan B, the Polish Wiktionary's thematic indexes for everyday words
// (owner decisions for epic BJ-E24, OQ-211…OQ-215).
import type { CountryImport, CountryWdList, ImportFile, PipelineCountry } from '../country';
import { CITIES, DOG_BREEDS, SPORTS, WATERS_WORLD, labelsOf, taxaTitlesOf } from '../queries';

const LANG = 'pl';
const ORIGINAL = 'LicenseRef-Original';
const STORY = 'BJ-427';

/** Licences Poland defines in `packages/content/src/pl/index.ts` (OQ-213). */
const TERYT_LICENCE = 'LicenseRef-GUS-TERYT';
const PRNG_LICENCE = 'LicenseRef-GUGiK-PRNG';
const LEGISLATION_LICENCE = 'LicenseRef-PL-Legislation';

/** Retrieval date of the downloaded files (research for epic BJ-E24). */
const FILES_OF = '2026-12-11';

/** Animals and plants from the Polish Wikipedia, with the genus words players write (BJ-427). */
const taxa = (list: string, about: string, groups: readonly string[]): CountryWdList => ({
  list,
  about,
  query: taxaTitlesOf(LANG, groups),
  taxa: true,
  headWords: 3,
  story: STORY,
});

const wd = (list: string, about: string, query: string): CountryWdList => ({
  list,
  about,
  query,
  story: STORY,
});

// ---- Files of the official registers, as `import --from <folder>` expects them. ----

const PESEL_DATASET = 'https://dane.gov.pl/pl/dataset/1667';
const TERYT_PAGE =
  'https://eteryt.stat.gov.pl/eTeryt/rejestr_teryt/udostepnianie_danych/baza_teryt/uzytkownicy_indywidualni/pobieranie/pliki_pelne.aspx';
const TERYT_FORM =
  'eTERYT "Pliki pełne", wersja urzędowa (a form: choose the register, download the ZIP and save it under this name)';
const PRNG_PAGE =
  'https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-nazw-geograficznych-prng/';
const KSNG_PAGE =
  'https://www.gov.pl/web/ksng/Urzedowy-wykaz-nazw-panstw-i-terytoriow-niesamodzielnych';
const KZIS_PDF = 'https://api.sejm.gov.pl/eli/acts/DU/2025/1534/text.pdf';
const FISH_DATASET = 'https://dane.gov.pl/pl/dataset/982';
const ESCO_URL = 'https://esco.ec.europa.eu';
const WIKTIONARY_URL =
  'https://pl.wiktionary.org/wiki/Kategoria:Indeks_tematyczny_języka_polskiego';

const SIMC: ImportFile = { name: 'SIMC_Urzedowy.zip', url: TERYT_PAGE, how: TERYT_FORM };
const TERC: ImportFile = { name: 'TERC_Urzedowy.zip', url: TERYT_PAGE, how: TERYT_FORM };
const PRNG_POLAND: ImportFile = {
  name: 'PRNG_OBIEKTY_FIZJOGRAFICZNE_XLSX.zip',
  url: 'https://opendata.geoportal.gov.pl/prng/PRNG_OBIEKTY_FIZJOGRAFICZNE_XLSX.zip',
};
const PRNG_WORLD: ImportFile = {
  name: 'PRNG_SWIAT_XLSX.zip',
  url: 'https://opendata.geoportal.gov.pl/prng/PRNG_SWIAT_XLSX.zip',
};
const KSNG: ImportFile = {
  name: 'ksng.txt',
  url: 'https://www.gov.pl/attachment/c60fce57-4f3d-4a32-8454-ba44b36b6203',
  how: 'the PDF "Urzędowy wykaz nazw państw i terytoriów niesamodzielnych" (8th edition 2025 with updates) as text: pdftotext -layout -enc UTF-8 <file>.pdf ksng.txt',
};
const WIKTIONARY: ImportFile = {
  name: 'wiktionary-pl-indeksy.json',
  url: 'https://pl.wiktionary.org/w/api.php',
  how: 'import --fetch: links (main namespace) of the index pages, MediaWiki API prop=links',
  api: { kind: 'wiktionary', site: 'pl.wiktionary.org' },
};

const TERYT_META = {
  source:
    'GUS, rejestr TERYT (Krajowy Rejestr Urzędowy Podziału Terytorialnego Kraju), stan na 2026-01-01',
  licence: TERYT_LICENCE,
  url: TERYT_PAGE,
  retrieved: FILES_OF,
};
const PRNG_POLAND_META = {
  source:
    'GUGiK, Państwowy Rejestr Nazw Geograficznych (PRNG), obiekty fizjograficzne, eksport 2026-12-10',
  licence: PRNG_LICENCE,
  url: PRNG_PAGE,
  retrieved: FILES_OF,
};
const PRNG_WORLD_META = {
  source:
    'GUGiK, Państwowy Rejestr Nazw Geograficznych (PRNG), nazwy geograficzne świata (ustalone przez KSNG), eksport 2026-11-13',
  licence: PRNG_LICENCE,
  url: PRNG_PAGE,
  retrieved: FILES_OF,
};
const KSNG_META = {
  source:
    'Komisja Standaryzacji Nazw Geograficznych poza Granicami Rzeczypospolitej Polskiej (KSNG), "Urzędowy wykaz nazw państw i terytoriów niesamodzielnych", wyd. 8 (2025) z aktualizacjami, gov.pl',
  licence: 'CC-BY-SA-4.0',
  url: KSNG_PAGE,
  retrieved: FILES_OF,
};

/** A list of the Polish Wiktionary's thematic index "Indeks:Polski - <page>". */
const wiktionary = (
  list: string,
  page: string,
  opts: { readonly adjectives?: boolean; readonly words?: readonly string[] } = {},
): CountryImport => ({
  list,
  about: `Wikisłownik, "Indeks:Polski - ${page}"`,
  files: [WIKTIONARY],
  read: {
    format: 'wiktionary-index',
    page: `Indeks:Polski - ${page}`,
    ...(opts.words === undefined ? {} : { words: opts.words }),
    adjectives: opts.adjectives ?? false,
    maxWords: 3,
  },
  meta: {
    source: `Wikisłownik (Polish Wiktionary), thematic index "Indeks:Polski - ${page}"`,
    licence: 'CC-BY-SA-4.0',
    url: WIKTIONARY_URL,
    retrieved: '2026-12-12',
  },
  story: STORY,
});

const IMPORTS: readonly CountryImport[] = [
  {
    list: 'imie-pesel',
    about: 'Imiona pierwsze osób żyjących w rejestrze PESEL, z liczbą osób (co najmniej 100)',
    files: [
      {
        name: 'pesel-imiona-meskie.csv',
        url: 'https://api.dane.gov.pl/media/resources/20260130/8_-_Wykaz_imion_m%C4%99skich_os%C3%B3b_%C5%BCyj%C4%85cych_wg_pola_imi%C4%99_pierwsze_wyst%C4%99puj%C4%85cych_w_rejestrze_PESEL_bez_zgon%C3%B3w.csv',
      },
      {
        name: 'pesel-imiona-zenskie.csv',
        url: 'https://api.dane.gov.pl/media/resources/20260130/8_-_Wykaz_imion_%C5%BCe%C5%84skich_os%C3%B3b_%C5%BCyj%C4%85cych_wg_pola_imi%C4%99_pierwsze_wyst%C4%99puj%C4%85cych_w_rejestrze_PESEL_bez_zgon%C3%B3w.csv',
      },
    ],
    read: { format: 'pesel-names', locale: LANG, minBearers: 100, minLength: 3 },
    meta: {
      source:
        'Ministerstwo Cyfryzacji, rejestr PESEL: wykaz imion pierwszych osób żyjących, stan na 2026-01-20 (dane.gov.pl, zbiór 1667)',
      licence: 'CC0-1.0',
      url: PESEL_DATASET,
      retrieved: FILES_OF,
    },
    story: STORY,
  },
  {
    list: 'miasto-teryt',
    about: 'Miasta w Polsce (miejscowości o prawach miasta, SIMC rodzaj 96)',
    files: [SIMC],
    read: { format: 'teryt-simc', kinds: ['96'] },
    meta: TERYT_META,
    story: STORY,
  },
  {
    list: 'wojewodztwo-teryt',
    about: 'Województwa (TERC)',
    files: [TERC],
    read: { format: 'teryt-terc', kind: 'województwo' },
    meta: TERYT_META,
    story: STORY,
  },
  {
    list: 'rzeka-prng',
    about: 'Rzeki w Polsce (PRNG, rodzaj obiektu "rzeka")',
    files: [PRNG_POLAND],
    read: {
      format: 'xlsx-names',
      sheet: 'PRNG_OBIEKTY_FIZJOGRAFICZNE_XLS',
      names: ['nazwa główna'],
      kind: { column: 'rodzaj obiektu', kinds: ['rzeka'] },
      maxWords: 4,
    },
    meta: PRNG_POLAND_META,
    story: STORY,
  },
  {
    list: 'rzeka-swiat-prng',
    about: 'Rzeki świata, polskie nazwy (PRNG świat, rodzaj obiektu "rzeka", z nazwami obocznymi)',
    files: [PRNG_WORLD],
    read: {
      format: 'xlsx-names',
      sheet: 'NG_NazwaGeograficznaSwiata',
      names: ['nazwa główna', 'nazwa oboczna'],
      kind: { column: 'rodzaj obiektu', kinds: ['rzeka'] },
      maxWords: 4,
    },
    meta: PRNG_WORLD_META,
    story: STORY,
  },
  {
    list: 'miasto-swiat-prng',
    about:
      'Miejscowości świata o polskich nazwach (PRNG świat, rodzaj obiektu "miejscowość", z nazwami obocznymi)',
    files: [PRNG_WORLD],
    read: {
      format: 'xlsx-names',
      sheet: 'NG_NazwaGeograficznaSwiata',
      names: ['nazwa główna', 'nazwa oboczna'],
      kind: { column: 'rodzaj obiektu', kinds: ['miejscowość'] },
      maxWords: 4,
    },
    meta: PRNG_WORLD_META,
    story: STORY,
  },
  {
    list: 'panstwo-ksng',
    about: 'Państwa (KSNG, nazwy krótkie)',
    files: [KSNG],
    read: { format: 'ksng-text', part: 'states' },
    meta: KSNG_META,
    story: STORY,
  },
  {
    list: 'stolica-ksng',
    about: 'Stolice państw (KSNG; każda polska nazwa osobno, obie stolice tam, gdzie są dwie)',
    files: [KSNG],
    read: { format: 'ksng-text', part: 'capitals' },
    meta: KSNG_META,
    story: STORY,
  },
  {
    list: 'zawod-kzis',
    about:
      'Zawody i specjalności (KZiS, rozporządzenie MRPiPS z 21.10.2025, Dz.U. 2025 poz. 1534), do 3 słów',
    files: [
      {
        name: 'kzis.txt',
        url: KZIS_PDF,
        how: 'the act as text: pdftotext -raw -enc UTF-8 text.pdf kzis.txt',
      },
    ],
    read: { format: 'occupation-codes-text', maxWords: 3 },
    meta: {
      source:
        'Klasyfikacja zawodów i specjalności (KZiS), załącznik do rozporządzenia Ministra Rodziny, Pracy i Polityki Społecznej z dnia 21 października 2025 r. (Dz.U. 2025 poz. 1534)',
      licence: LEGISLATION_LICENCE,
      url: KZIS_PDF,
      retrieved: FILES_OF,
    },
    story: STORY,
  },
  {
    list: 'zawod-esco',
    about: 'Zawody w ESCO v1.2, etykiety polskie (preferowane i alternatywne), do 3 słów',
    files: [
      {
        name: 'esco-occupations-pl.jsonl',
        url: 'https://ec.europa.eu/esco/api/search?language=pl&type=occupation&selectedVersion=v1.2.0',
        how: 'import --fetch: every occupation of the ESCO search API, Polish labels',
        api: { kind: 'esco', language: LANG },
      },
    ],
    read: { format: 'esco-occupations', language: LANG, maxWords: 3, maxChars: 40 },
    meta: {
      source:
        'ESCO (European Skills, Competences, Qualifications and Occupations) v1.2, Polish occupation labels, © European Union',
      licence: 'CC-BY-4.0',
      url: ESCO_URL,
      retrieved: FILES_OF,
    },
    story: STORY,
  },
  {
    list: 'ryba-mrirw',
    about: 'Oznaczenia handlowe gatunków ryb (nazwa polska, szczegółowa i alternatywna)',
    files: [
      {
        name: 'ryby.xlsx',
        url: FISH_DATASET,
        how: 'resource "Wykaz oznaczeń handlowych gatunków ryb" of the dataset (XLSX)',
      },
    ],
    read: {
      format: 'xlsx-names',
      sheet: 'RYBY',
      names: ['Nazwa polska', 'Nazwa polska szczegółowa', 'Nazwa polska alternatywna'],
      maxWords: 3,
    },
    meta: {
      source:
        'Ministerstwo Rolnictwa i Rozwoju Wsi, wykaz oznaczeń handlowych gatunków ryb, wrzesień 2026 (dane.gov.pl, zbiór 982)',
      licence: 'CC0-1.0',
      url: FISH_DATASET,
      retrieved: FILES_OF,
    },
    story: STORY,
  },
  // Everyday words (OQ-214): the index pages the research found clean enough.
  wiktionary('wikt-ssaki', 'Ssaki'),
  wiktionary('wikt-ptaki', 'Ptaki'),
  wiktionary('wikt-ryby', 'Ryby'),
  wiktionary('wikt-owady', 'Owady'),
  wiktionary('wikt-plazy-gady', 'Płazy i gady'),
  wiktionary('wikt-rasy-psow', 'Rasy psów'),
  // Not members: the word "owoc" itself and "buk" (beech).
  wiktionary('wikt-owoce', 'Owoce', { words: ['owoc', 'buk'] }),
  wiktionary('wikt-warzywa', 'Warzywa'),
  wiktionary('wikt-napoje', 'Napoje', { words: ['napój'] }),
  // Generic words the index links too ("część", "pływanie").
  wiktionary('wikt-ubrania', 'Ubrania', {
    words: ['akcesorium', 'część', 'dodatek', 'pływanie', 'ubranie'],
  }),
  wiktionary('wikt-obuwie', 'Obuwie'),
  wiktionary('wikt-czesci-ciala', 'Części ciała'),
  wiktionary('wikt-instrumenty', 'Instrumenty muzyczne'),
  // Colours are adjectives in Polish ("czerwony"), so they stay.
  wiktionary('wikt-kolory', 'Kolory', { adjectives: true }),
  // Some job titles are adjectives used as nouns ("księgowy", "kościelny").
  wiktionary('wikt-zawody', 'Zawody', { adjectives: true }),
];

export const country: PipelineCountry = {
  languageName: 'Polish',

  // Polish bundles (BJ-427). Shared type ids where the meaning is the same (`stad` = miasto,
  // `djur` = zwierzę); Poland adds `polsk-ort` (cities of Poland), `wojewodztwo` and `rzeka`.
  inputs: {
    stad: [
      'miasto-teryt',
      'miasto-swiat-prng',
      'stolica-ksng',
      'wd-miasta-swiat',
      'wd-miasta-duze-swiat',
    ],
    'polsk-ort': ['miasto-teryt'],
    wojewodztwo: ['wojewodztwo-teryt'],
    land: ['panstwo-ksng'],
    huvudstad: ['stolica-ksng'],
    rzeka: ['rzeka-prng', 'rzeka-swiat-prng', 'wd-rzeki-swiat'],
    djur: [
      'wd-zwierzeta',
      'wd-ptaki',
      'wd-ryby',
      'wd-owady',
      'wd-rasy-psow',
      'ryba-mrirw',
      'wikt-ssaki',
      'wikt-ptaki',
      'wikt-ryby',
      'wikt-owady',
      'wikt-plazy-gady',
      'wikt-rasy-psow',
    ],
    fagel: ['wd-ptaki', 'wikt-ptaki'],
    fisk: ['wd-ryby', 'ryba-mrirw', 'wikt-ryby'],
    insekt: ['wd-owady', 'wikt-owady'],
    vaxt: ['wd-rosliny', 'wikt-owoce', 'wikt-warzywa'],
    svamp: ['wd-grzyby'],
    frukt: ['wikt-owoce', 'wd-owoce'],
    gronsak: ['wikt-warzywa', 'wd-warzywa'],
    dryck: ['wikt-napoje'],
    fornamn: ['imie-pesel'],
    yrke: ['zawod-kzis', 'zawod-esco', 'wikt-zawody', 'wd-zawody'],
    sport: ['wd-dyscypliny'],
    klader: ['wikt-ubrania', 'wikt-obuwie'],
    farg: ['wikt-kolory'],
    instrument: ['wikt-instrumenty', 'wd-instrumenty'],
    kroppsdel: ['wikt-czesci-ciala'],
  },

  // First names: PESEL, at least 200 bearers (OQ-211).
  nameLists: [
    {
      list: 'imie-pesel',
      min: 200,
      source: 'rejestr PESEL, Ministerstwo Cyfryzacji, dane.gov.pl, CC0',
    },
  ],

  wdLists: [
    wd(
      'wd-miasta-swiat',
      'miasta świata',
      labelsOf(LANG, CITIES.slice(0, 1), { minSitelinks: 40 }),
    ),
    wd(
      'wd-miasta-duze-swiat',
      'duże miasta i miasteczka świata',
      labelsOf(LANG, CITIES.slice(1), { minSitelinks: 40 }),
    ),
    wd(
      'wd-rzeki-swiat',
      'znane rzeki świata',
      labelsOf(LANG, WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
    ),
    wd('wd-rasy-psow', 'rasy psów', labelsOf(LANG, DOG_BREEDS, { minSitelinks: 3 })),
    // Not `wd-sport`: a list name is shared by every country that has it.
    wd(
      'wd-dyscypliny',
      'dyscypliny sportu',
      labelsOf(LANG, SPORTS, { minSitelinks: 10, sub: true }),
    ),
    wd(
      'wd-instrumenty',
      'instrumenty muzyczne',
      labelsOf(LANG, ['Q34379'], { minSitelinks: 10, deep: true }),
    ),
    wd(
      'wd-owoce',
      'owoce',
      labelsOf(LANG, ['Q3314483', 'Q1364'], { minSitelinks: 15, deep: true }),
    ),
    wd('wd-warzywa', 'warzywa', labelsOf(LANG, ['Q11004'], { minSitelinks: 15, deep: true })),
    // One lower-case word: the generic job titles ESCO and KZiS lack ("nauczyciel", OQ-215).
    wd(
      'wd-zawody',
      'zawody (jedno słowo)',
      labelsOf(LANG, ['Q28640', 'Q12737077'], {
        minSitelinks: 10,
        sub: true,
        pattern: '^[a-ząćęłńóśźż]+$',
      }),
    ),
    taxa('wd-ptaki', 'ptaki', ['Q5113']),
    // ray-finned fish, cartilaginous fish, cyclostomes (as for Romania)
    taxa('wd-ryby', 'ryby', ['Q127282', 'Q25371', 'Q500266']),
    taxa('wd-owady', 'owady', ['Q1390']),
    taxa('wd-zwierzeta', 'ssaki, gady, płazy, pajęczaki, mięczaki i skorupiaki', [
      'Q7377',
      'Q10811',
      'Q10908',
      'Q1358',
      'Q25326',
      'Q25364',
    ]),
    taxa('wd-rosliny', 'rośliny', ['Q756']),
    taxa('wd-grzyby', 'grzyby', ['Q764']),
  ],

  imports: IMPORTS,

  // Optional `fetch-wikidata` step (OQ-4).
  wikidataClasses: {
    wojewodztwo: ['Q150093'], // voivodeship of Poland
    land: ['Q6256'], // country
  },

  // Polish species names are "noun + adjective" ("Sikora modra"), which the default Latin-name
  // endings would drop; `taxaTitlesOf` leaves the Latin titles out in the query instead.
  latinNameEndings: [],

  serverData: {
    country: {
      source: 'Kubi project (packages/game-core/src/languages/pl.json)',
      licence: ORIGINAL,
      migrations: [
        '20261213100000_bj_country_pl_register.sql',
        '20261213100200_bj_country_pl_register_2.sql',
        '20261213100400_bj_country_pl_register_3.sql',
      ],
    },
    library: {
      source: 'Kubi project (authored in packages/content/src/pl/categories.ts)',
      licence: ORIGINAL,
      migrations: ['20261213100300_bj_country_pl_library.sql'],
    },
    seasons: {
      source: 'Kubi project (authored in packages/content/src/pl/seasons.ts)',
      licence: ORIGINAL,
      migrations: ['20261213100300_bj_country_pl_library.sql'],
    },
    profanity: {
      source:
        'Kubi project (compact hand-curated list, BJ-427: packages/content/profanity/pl.json; English list as for Sweden)',
      licence: ORIGINAL,
      migrations: ['20261203110000_bj_profanity.sql', '20261213100100_bj_country_pl_profanity.sql'],
    },
  },
};
