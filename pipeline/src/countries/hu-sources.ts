// Hungary's imported lists (BJ-439): official sources first (the first-names decree, the KSH
// gazetteer and occupation classification, the annexes of two laws), ESCO for occupations,
// English Wiktionary for everyday words, and generic animal and plant words derived from the
// species lists. Each loader is the recorded recipe of its seed list; `npm run source-import -w
// @bokstavsjakt/pipeline -- hu` runs them. The research behind the choices is summarised in
// supabase/seed/hu/README.md and docs/OPEN-QUESTIONS.md (OQ-242…OQ-246).

import type { CountrySourceImport, ImportContext } from '../country';
import { escoLabels, escoOccupations } from '../esco';
import { cleanEntries, headWords, htmlTableRows, htmlText, xlsxSheetRows } from '../sources';
import { categoryEntries } from '../wiktionary-en';

const LOCALE = 'hu-HU';
/** Lists taken from the text of Hungarian law (licence defined in packages/content/src/hu). */
export const HU_LEGISLATION = 'LicenseRef-HU-Legislation';
const LEGISLATION = 'Hungarian legislation, not protected by copyright (Szjt. 1. § (4))';

const text = async (ctx: ImportContext, url: string): Promise<string> =>
  (await ctx.get(url)).toString('utf8');

// ---------------------------------------------------------------- first names (decree annex)

/** The letter headings between the names of the annex ("A", "Cs", "Dzs"). */
const HEADING = /^(?:[A-ZÁÉÍÓÖŐÚÜŰ]|Cs|Dz|Dzs|Gy|Ly|Ny|Sz|Ty|Zs)$/u;

/**
 * The numbered names of one part of the annex of the first-names decree: "1. Abélia 2. Abiáta …"
 * from `header` to `until` (or the end). Every name is one word; a letter heading may follow it.
 * Throws when the numbering holds anything else, so a changed layout is noticed.
 */
export function decreeNames(pageText: string, header: string, until: string | null): string[] {
  const start = pageText.indexOf(header);
  if (start === -1) throw new Error(`decree: "${header}" not found`);
  const end = until === null ? -1 : pageText.indexOf(until, start + header.length);
  const tokens = pageText
    .slice(start + header.length, end === -1 ? undefined : end)
    .trim()
    .split(' ');
  const names: string[] = [];
  let at = tokens.indexOf('1.');
  for (let n = 1; at !== -1; n++) {
    const next = tokens.indexOf(`${n + 1}.`, at + 1);
    const item = tokens.slice(at + 1, next === -1 ? at + 2 : next);
    const [name, heading, ...rest] = item;
    if (
      name === undefined ||
      rest.length > 0 ||
      (heading !== undefined && !HEADING.test(heading))
    ) {
      throw new Error(`decree: unexpected entry ${n}: "${item.join(' ')}"`);
    }
    names.push(name);
    at = next;
  }
  return names;
}

const NAMES_DECREE = 'https://net.jogtar.hu/jogszabaly?docid=A2500010.KUI';
const namesSource = (part: string): string =>
  `10/2025. (IX. 3.) KIM rendelet a magyar utónévjegyzékről, 1. melléklet, ${part} (in force since 2025-09-04; official text https://njt.jog.gov.hu/jogszabaly/2025-10-20-8O, consolidated text from net.jogtar.hu); ${LEGISLATION}`;

// ---------------------------------------------------------------- KSH gazetteer (Helységnévtár)

const KSH_GAZETTEER = 'https://www.ksh.hu/docs/helysegnevtar/hnt_letoltes_2026.xlsx';
const KSH_SOURCE =
  'KSH (Központi Statisztikai Hivatal), Magyarország helységnévtára 2026, state 2026-01-01; Forrás: KSH';

/** The rows of the gazetteer's first sheet (name, KSH code, legal status, county, …). */
const gazetteer = async (ctx: ImportContext): Promise<string[][]> =>
  xlsxSheetRows(await ctx.get(KSH_GAZETTEER), 1)
    .slice(3)
    .filter((r) => (r[0] ?? '') !== '' && r[0] !== 'Összesen');

/** Every settlement (city, town, village), without the 23 districts of Budapest. */
export const kshSettlements = (rows: readonly string[][]): string[] =>
  cleanEntries(
    rows.filter((r) => r[2] !== 'fővárosi kerület').map((r) => r[0] as string),
    { locale: LOCALE },
  );

/**
 * The 19 counties, each as the bare name and with "vármegye" (the official word since 2023) and
 * "megye" (the older one players still write) appended.
 */
export const kshCounties = (rows: readonly string[][]): string[] =>
  cleanEntries(
    [...new Set(rows.map((r) => r[3] ?? ''))]
      .filter((c) => c !== '' && c !== 'főváros')
      .flatMap((c) => [c, `${c} vármegye`, `${c} megye`]),
    { locale: LOCALE },
  );

// ---------------------------------------------------------------- waters (national assets act)

const WATERS_ACT = 'https://net.jogtar.hu/jogszabaly?docid=A1100196.TV';
/** Ditches, canals, pumping stations, unnamed and side branches are not what players mean. */
const NOT_A_WATER = /árok|csatorna|szívó|Névtelen|mellékág|ág$|^Határ menti/u;

/**
 * Rivers, streams and their receiving waters, reservoirs and natural lakes of annex 1 A) of the
 * national assets act (2011. évi CXCVI. törvény). The annex mixes tables and running text; the
 * parts are cut at their headings.
 */
export function watersOfAct(html: string): string[] {
  const from = html.indexOf('1. melléklet a 2011. évi CXCVI. törvényhez');
  const annex = html.slice(
    from,
    html.indexOf('2. melléklet a 2011. évi CXCVI. törvényhez', from + 100),
  );
  const cut = (a: string, z: string): string => {
    const x = annex.indexOf(a);
    return x === -1 ? '' : annex.slice(x, annex.indexOf(z, x + a.length));
  };
  const rows = (part: string): string[][] =>
    htmlTableRows(part)
      .map((r) => r.filter((c) => c !== '' && c !== '*'))
      .filter((r) => r.length > 0);
  const length = /^\d+(,\d+)?( km)?$/u;
  const names: string[] = [];
  const rivers = cut('1. Az államhatárt alkotó vagy metsző folyók', '2. az 1. pontban felsorolt');
  for (const r of rows(rivers)) {
    if (
      r.length >= 2 &&
      length.test(r[r.length - 1] as string) &&
      !/^[a-z]{1,2}\)$/u.test(r[0] as string)
    ) {
      names.push(r[0] as string);
    } else if (r.length >= 3 && length.test(r[r.length - 1] as string)) {
      names.push(r[r.length - 2] as string);
    }
  }
  // Branches written as running text: "ab) Mosoni-Duna 125 km".
  for (const m of htmlText(rivers).matchAll(/[a-z]{2}\) ([^<]{3,40}?) \d+ km/gu))
    names.push(m[1] as string);
  for (const r of rows(
    cut(
      '4. Az államhatárt alkotó vagy metsző vízfolyások',
      'II. Az állam kizárólagos tulajdonában lévő vízilétesítmények',
    ),
  )) {
    if (r.length >= 3 && length.test(r[r.length - 1] as string))
      names.push(r[0] as string, r[1] as string);
  }
  for (const r of rows(
    cut('7. Az államhatárt alkotó vagy metsző, valamint a 20 m', 'Összetett vízilétesítmények'),
  )) {
    if (r.length === 2 && length.test(r[1] as string)) names.push(r[0] as string);
  }
  const lakes = htmlText(cut('III. Természetes tavak', 'országos törzshálózati vasúti pályák'));
  for (const m of lakes.matchAll(/\d\. a ([A-ZÁÉÍÓÖŐÚÜŰ][^ ,(]+)/gu)) names.push(m[1] as string);
  return cleanEntries(
    names.map((n) =>
      n
        .replace(/\s*\*+$/u, '')
        .replace(/^[a-z]{2}\) /u, '')
        .trim()
        .replace(/\.$/u, ''),
    ),
    { locale: LOCALE, exclude: NOT_A_WATER },
  );
}

// ---------------------------------------------------------------- protected species (decree)

const SPECIES_DECREE = 'https://net.jogtar.hu/jogszabaly?docid=A0100013.KOM';

/** Group of the species list by the Latin heading rows of the decree's tables. */
const GROUPS: Readonly<Record<string, SpeciesGroup>> = {
  BRYOPHYTA: 'plant',
  PTERIDOPHYTA: 'plant',
  'GYMNO- SPERMATOPHYTA': 'plant',
  'ANGIO- SPERMATOPHYTA': 'plant',
  GYMNOSPERMATOPHYTA: 'plant',
  ANGIOSPERMATOPHYTA: 'plant',
  ANNELIDA: 'animal',
  MOLLUSCA: 'animal',
  ARTHROPODA: 'animal',
  COLLEMBOLA: 'animal',
  CRUSTACEA: 'animal',
  CHILOPODA: 'animal',
  CHILOGNATHA: 'animal',
  ARANEAE: 'animal',
  ECHINODERMATA: 'animal',
  INSECTA: 'insect',
  VERTABRATA: 'animal',
  CEPHALASPIDOMORPHI: 'fish',
  OSTEICHTHYES: 'fish',
  AMPHIBIA: 'animal',
  REPTILIA: 'animal',
  AVES: 'bird',
  MAMMALIA: 'mammal',
};
export type SpeciesGroup = 'plant' | 'animal' | 'insect' | 'fish' | 'bird' | 'mammal';

/** A row that names a whole genus or group, not one species. */
const NOT_A_SPECIES =
  /(^| )(faj|fajok|faja|fajai|alfaj|alfajai|nemzetség)( |$)|^valamennyi|^összes/u;

/**
 * The Hungarian names of the protected species of one group in the annexes of 13/2001. (V. 9.)
 * KöM rendelet. Tables start with a header row ("Rendszertani kategória … Magyar elnevezés");
 * heading rows (class, order, family) carry the Latin group; a species row has the Hungarian
 * name in column E (7-cell rows) or D (5-cell rows). Names in parentheses are other names.
 */
export function protectedSpecies(html: string, wanted: SpeciesGroup): string[] {
  const names: string[] = [];
  let group: SpeciesGroup | null = null;
  let started = false;
  for (const c of htmlTableRows(html)) {
    if (c.length < 4) continue;
    if (c.includes('Rendszertani kategória')) {
      started = true;
      group = null;
      continue;
    }
    if (!started) continue;
    const category = (c[1] as string).replace(/\*/gu, '').trim();
    group = GROUPS[category] ?? group;
    if (category !== '' || group !== wanted) continue;
    const name = (c[c.length >= 6 ? 4 : 3] as string).replace(/(?<=[^\d\s])\s?\d$/u, '').trim();
    if (name === '' || name === 'nincs magyar neve') continue;
    const alt = /^(.*?)\s*\((.*)\)\s*\*?$/u.exec(name);
    const all = alt ? [alt[1] as string, ...(alt[2] as string).split(/\s*[,;]\s*/u)] : [name];
    names.push(...all.map((n) => n.replace(/\*/gu, '').trim()));
  }
  return cleanEntries(names, { locale: LOCALE, exclude: NOT_A_SPECIES });
}

const speciesSource = (what: string): string =>
  `13/2001. (V. 9.) KöM rendelet a védett és a fokozottan védett növény- és állatfajokról, annexes 1, 2, 7 and 8: ${what} (state in force 2025-08-01; consolidated text from net.jogtar.hu); ${LEGISLATION}`;

// ---------------------------------------------------------------- occupations (FEOR-08, ESCO)

const FEOR = 'https://www.ksh.hu/docs/szolgaltatasok/hun/feor08/';

/** The unit-group pages linked from the FEOR-08 index ("1/1110.html"). */
export const feorPages = (index: string): string[] => [
  ...new Set([...index.matchAll(/href="(\d\/\d{4}\.html)"/gu)].map((m) => m[1] as string)),
];

/**
 * The typical job titles ("Jellemző munkakörök") of one FEOR-08 unit-group page. Two one-word
 * titles in one line ("Hírlapárus, trafikos") count as two.
 */
export function feorRoles(page: string): string[] {
  const list = /<ul class="occ_role">([\s\S]*?)<\/ul>/u.exec(page)?.[1] ?? '';
  return [...list.matchAll(/<li>([\s\S]*?)<\/li>/gu)].flatMap((m) => {
    const role = htmlText(m[1] as string);
    const parts = role.split(', ');
    return parts.length > 1 && parts.every((p) => p !== '' && !/[ ()]/u.test(p)) ? parts : [role];
  });
}

/** Occupation forms as for ESCO (BJ-414): at most 4 words and 40 characters, no punctuation. */
const occupations = (labels: readonly string[]): string[] =>
  cleanEntries(
    labels.filter((l) => !/[,;:]/u.test(l)),
    { locale: LOCALE, maxWords: 4, maxLength: 40 },
  );

// ---------------------------------------------------------------- everyday words (Wiktionary)

const wiktionary = (
  list: string,
  topic: string,
  about: string,
  depth = 1,
): CountrySourceImport => ({
  list,
  about,
  source: `English Wiktionary, Hungarian entries of Category:hu:${topic} and its subcategories (depth ${depth}), Wiktionary contributors`,
  licence: 'CC-BY-SA-4.0',
  url: `https://en.wiktionary.org/wiki/Category:hu:${topic.replace(/ /gu, '_')}`,
  story: 'BJ-439',
  load: async (ctx) =>
    cleanEntries(await categoryEntries(ctx.get, `Category:hu:${topic}`, depth), {
      locale: LOCALE,
      maxWords: 3,
    }),
});

// ---------------------------------------------------------------- the imports, in run order

export const HU_IMPORTS: readonly CountrySourceImport[] = [
  {
    list: 'fiu',
    about: 'Férfi utónevek (boys’ names that may be registered in Hungary)',
    source: namesSource('2. Férfi utónevek'),
    licence: HU_LEGISLATION,
    url: NAMES_DECREE,
    story: 'BJ-439',
    load: async (ctx) =>
      cleanEntries(
        decreeNames(htmlText(await text(ctx, NAMES_DECREE)), '2. Férfi utónevek', null),
        {
          locale: LOCALE,
          maxWords: 1,
        },
      ),
  },
  {
    list: 'lany',
    about: 'Női utónevek (girls’ names that may be registered in Hungary)',
    source: namesSource('1. Női utónevek'),
    licence: HU_LEGISLATION,
    url: NAMES_DECREE,
    story: 'BJ-439',
    load: async (ctx) =>
      cleanEntries(
        decreeNames(
          htmlText(await text(ctx, NAMES_DECREE)),
          '1. Női utónevek',
          '2. Férfi utónevek',
        ),
        { locale: LOCALE, maxWords: 1 },
      ),
  },
  {
    list: 'telepules',
    about: 'Magyarország települései (every city, town and village, 2026-01-01)',
    source: KSH_SOURCE,
    licence: 'CC-BY-4.0',
    url: KSH_GAZETTEER,
    story: 'BJ-439',
    load: async (ctx) => kshSettlements(await gazetteer(ctx)),
  },
  {
    list: 'varmegye',
    about: 'Vármegyék (the 19 counties; "vármegye" and "megye" appended by the importer)',
    source: KSH_SOURCE,
    licence: 'CC-BY-4.0',
    url: KSH_GAZETTEER,
    story: 'BJ-439',
    load: async (ctx) => kshCounties(await gazetteer(ctx)),
  },
  {
    list: 'viz-torveny',
    about: 'Folyók, patakok, tározók és természetes tavak (state-owned waters)',
    source: `2011. évi CXCVI. törvény a nemzeti vagyonról, 1. melléklet A) (state in force 2026-10-01; consolidated text from net.jogtar.hu); ${LEGISLATION}`,
    licence: HU_LEGISLATION,
    url: WATERS_ACT,
    story: 'BJ-439',
    load: async (ctx) => watersOfAct(await text(ctx, WATERS_ACT)),
  },
  ...(
    [
      ['vedett-emlos', 'mammal', 'Védett emlősök (protected mammals)'],
      ['vedett-madar', 'bird', 'Védett madarak (protected birds)'],
      ['vedett-hal', 'fish', 'Védett halak és ingolák (protected fish and lampreys)'],
      ['vedett-rovar', 'insect', 'Védett rovarok (protected insects)'],
      [
        'vedett-egyeb-allat',
        'animal',
        'Védett kétéltűek, hüllők, puhatestűek, pókok, rákok és más állatok',
      ],
      ['vedett-noveny', 'plant', 'Védett növények (protected mosses, ferns and seed plants)'],
    ] as const
  ).map(([list, group, about]): CountrySourceImport => ({
    list,
    about,
    source: speciesSource(about),
    licence: HU_LEGISLATION,
    url: SPECIES_DECREE,
    story: 'BJ-439',
    load: async (ctx) => protectedSpecies(await text(ctx, SPECIES_DECREE), group),
  })),
  {
    list: 'feor-munkakor',
    about: 'Jellemző munkakörök (typical job titles of the 485 FEOR-08 unit groups)',
    source:
      'KSH, Foglalkozások Egységes Osztályozási Rendszere (FEOR-08), typical job titles of the unit groups; Forrás: KSH',
    licence: 'CC-BY-4.0',
    url: `${FEOR}feorlista.html`,
    story: 'BJ-439',
    load: async (ctx) => {
      const roles: string[] = [];
      for (const page of feorPages(await text(ctx, `${FEOR}feorlista.html`))) {
        roles.push(...feorRoles(await text(ctx, `${FEOR}${page}`)));
      }
      return occupations(roles);
    },
  },
  {
    list: 'esco-foglalkozas',
    about: 'Foglalkozások (ESCO occupations: preferred and alternative Hungarian labels)',
    source:
      'ESCO (European Skills, Competences, Qualifications and Occupations) v1.2 (the label BJ-414 used; the search API names no version, OQ-243), Hungarian occupation labels, © European Union; BJ-439',
    licence: 'CC-BY-4.0',
    url: 'https://esco.ec.europa.eu',
    story: 'BJ-439',
    load: async (ctx) => occupations(escoLabels(await escoOccupations(ctx.get, 'hu'))),
  },
  wiktionary('wikt-gyumolcs', 'Fruits', 'Gyümölcsök (fruits)'),
  wiktionary('wikt-zoldseg', 'Vegetables', 'Zöldségek (vegetables)'),
  wiktionary('wikt-fuszer', 'Spices and herbs', 'Fűszerek (spices and herbs)'),
  wiktionary('wikt-ital', 'Beverages', 'Italok (drinks)'),
  wiktionary('wikt-ruha', 'Clothing', 'Ruhák (clothing, footwear, headwear)'),
  wiktionary('wikt-testresz', 'Body parts', 'Testrészek (body parts)'),
  wiktionary('wikt-hangszer', 'Musical instruments', 'Hangszerek (musical instruments)'),
  wiktionary('wikt-jarmu', 'Vehicles', 'Járművek (vehicles)'),
  wiktionary('wikt-fa', 'Trees', 'Fák (trees)'),
  wiktionary('wikt-virag', 'Flowers', 'Virágok (flowers)'),
  wiktionary('wikt-szin', 'Colors', 'Színek (colours)'),
  wiktionary('wikt-sport', 'Sports', 'Sportágak (sports)'),
  // The official lists name jobs in full ("középiskolai tanár"); the bare words players write
  // ("tanár") come from here (OQ-244).
  wiktionary('wikt-foglalkozas', 'Occupations', 'Foglalkozások (occupations, the bare words)'),
  wiktionary('wikt-emlos', 'Mammals', 'Emlősök (mammals)', 2),
  wiktionary('wikt-madar', 'Birds', 'Madarak (birds)', 2),
  wiktionary('wikt-hal', 'Fish', 'Halak (fish)', 2),
  wiktionary('wikt-rovar', 'Insects', 'Rovarok (insects)', 2),
  wiktionary('wikt-hullo', 'Reptiles', 'Hüllők (reptiles)'),
  wiktionary('wikt-keteltu', 'Amphibians', 'Kétéltűek (amphibians)'),
  ...(
    [
      [
        'allat-alapszo',
        'Állatok köznapi neve (head words of at least 3 animal species names: "szürke farkas" → "farkas")',
        [
          'wd-allatok',
          'wd-madarak',
          'wd-halak',
          'wd-rovarok',
          'vedett-emlos',
          'vedett-madar',
          'vedett-hal',
          'vedett-rovar',
          'vedett-egyeb-allat',
        ],
      ],
      [
        'noveny-alapszo',
        'Növények köznapi neve (head words of at least 3 plant species names)',
        ['wd-novenyek', 'vedett-noveny'],
      ],
      [
        'gomba-alapszo',
        'Gombák köznapi neve (head words of at least 3 fungus species names)',
        ['wd-gombak'],
      ],
    ] as const
  ).map(([list, about, from]): CountrySourceImport => ({
    list,
    about,
    source: `Derived from the seed lists ${from.join(', ')} (Wikidata, CC0, and Hungarian legislation): the last word of multi-word species names that end at least 3 names`,
    licence: 'CC0-1.0',
    url: null,
    story: 'BJ-439',
    load: async (ctx) =>
      cleanEntries(
        headWords(
          from.flatMap((l) => ctx.seed(l)),
          { min: 3, locale: LOCALE, skip: ['félék', 'formák', 'alakúak'] },
        ),
        { locale: LOCALE, maxWords: 1 },
      ),
  })),
];
