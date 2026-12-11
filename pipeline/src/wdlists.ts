// Recorded Wikidata seed lists (BJ-422). Each entry's SPARQL query is written into the header of
// its generated `seed/<lang>/<list>.txt`, so a list can be re-run and reviewed; `npm run
// wd-lists -w @bokstavsjakt/pipeline` refreshes them all (network). Only classes whose members are
// clean answers are used (places, waters, dog breeds, sports, colours); noisy classes such as
// food or clothing stay hand-made.

import type { BundleLang } from './bundle';

export interface WdList {
  readonly lang: BundleLang;
  /** Seed list name, `seed/<lang>/<list>.txt`. */
  readonly list: string;
  /** What the list holds, for the header and the provenance. */
  readonly about: string;
  /** SPARQL selecting `?label`. */
  readonly query: string;
}

/** Labels in `lang` of items that are instances (or, with `sub`, direct subclasses) of `classes`. */
function labelsOf(
  lang: BundleLang,
  classes: readonly string[],
  opts: { readonly country?: string; readonly minSitelinks?: number; readonly sub?: boolean } = {},
): string {
  const { country, minSitelinks = 0, sub = false } = opts;
  return [
    'SELECT DISTINCT ?label WHERE {',
    ` VALUES ?c { ${classes.map((c) => `wd:${c}`).join(' ')} }`,
    // The country first: it is the most selective pattern and keeps big queries under the timeout.
    country ? ` ?i wdt:P17 wd:${country}.` : '',
    ` ?i wdt:P31${sub ? '|wdt:P279' : ''} ?c; rdfs:label ?label${minSitelinks > 0 ? '; wikibase:sitelinks ?s' : ''}.`,
    ` FILTER(LANG(?label) = "${lang}"${minSitelinks > 0 ? ` && ?s >= ${minSitelinks}` : ''})`,
    '}',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

const SWEDEN = 'Q34';
const ROMANIA = 'Q218';
/** river, lake, reservoir */
const WATERS_LOCAL = ['Q4022', 'Q23397', 'Q131681'];
/** river, lake, sea, bay, strait, ocean */
const WATERS_WORLD = ['Q4022', 'Q23397', 'Q165', 'Q39594', 'Q37901', 'Q9430'];
/** city, big city, million city, town */
const CITIES = ['Q515', 'Q1549591', 'Q1637706', 'Q3957'];
/** sport, type of sport, team sport, individual sport */
const SPORTS = ['Q349', 'Q31629', 'Q216048', 'Q2755547'];
/** colour, shade of a colour */
const COLOURS = ['Q1075', 'Q14943'];

export const WD_LISTS: readonly WdList[] = [
  {
    lang: 'sv',
    list: 'wd-tatort',
    about: 'tätorter i Sverige',
    query: labelsOf('sv', ['Q12813115']),
  },
  {
    lang: 'sv',
    list: 'wd-smaort',
    about: 'småorter i Sverige',
    query: labelsOf('sv', ['Q14839548']),
  },
  {
    lang: 'sv',
    list: 'wd-vatten-se',
    about: 'sjöar, vattendrag och magasin i Sverige',
    query: labelsOf('sv', WATERS_LOCAL, { country: SWEDEN, minSitelinks: 3 }),
  },
  {
    lang: 'sv',
    list: 'wd-vatten-varld',
    about: 'kända vatten i världen',
    query: labelsOf('sv', WATERS_WORLD, { minSitelinks: 30 }),
  },
  {
    lang: 'sv',
    list: 'wd-stad-varld',
    about: 'kända städer i världen',
    query: labelsOf('sv', CITIES, { minSitelinks: 40 }),
  },
  {
    lang: 'sv',
    list: 'wd-hundras',
    about: 'hundraser',
    query: labelsOf('sv', ['Q39367'], { minSitelinks: 3 }),
  },
  {
    lang: 'sv',
    list: 'wd-sport',
    about: 'sporter',
    query: labelsOf('sv', SPORTS, { minSitelinks: 10, sub: true }),
  },
  {
    lang: 'sv',
    list: 'wd-farg',
    about: 'färger',
    query: labelsOf('sv', COLOURS, { minSitelinks: 8, sub: true }),
  },
  {
    lang: 'ro',
    list: 'wd-localitati',
    about: 'localități din România (municipii, orașe, comune, sate)',
    query: labelsOf('ro', ['Q640364', 'Q16858213', 'Q659103', 'Q532'], { country: ROMANIA }),
  },
  {
    lang: 'ro',
    list: 'wd-ape-ro',
    about: 'râuri, lacuri și lacuri de acumulare din România',
    query: labelsOf('ro', WATERS_LOCAL, { country: ROMANIA }),
  },
  {
    lang: 'ro',
    list: 'wd-ape-lume',
    about: 'lacuri, mări și oceane cunoscute din lume',
    // Split from the rivers: one query over all world waters times out for Romanian labels.
    query: labelsOf('ro', WATERS_WORLD.slice(1), { minSitelinks: 30 }),
  },
  {
    lang: 'ro',
    list: 'wd-rauri-lume',
    about: 'râuri cunoscute din lume',
    query: labelsOf('ro', WATERS_WORLD.slice(0, 1), { minSitelinks: 30 }),
  },
  {
    lang: 'ro',
    list: 'wd-orase-lume',
    about: 'orașe cunoscute din lume',
    // Split in two: one query over all city classes times out for Romanian labels.
    query: labelsOf('ro', CITIES.slice(0, 1), { minSitelinks: 40 }),
  },
  {
    lang: 'ro',
    list: 'wd-orase-mari-lume',
    about: 'orașe mari și târguri cunoscute din lume',
    query: labelsOf('ro', CITIES.slice(1), { minSitelinks: 40 }),
  },
  {
    lang: 'ro',
    list: 'wd-rase-caini',
    about: 'rase de câini',
    query: labelsOf('ro', ['Q39367'], { minSitelinks: 3 }),
  },
  {
    lang: 'ro',
    list: 'wd-sport',
    about: 'sporturi',
    query: labelsOf('ro', SPORTS, { minSitelinks: 10, sub: true }),
  },
  {
    lang: 'ro',
    list: 'wd-culori',
    about: 'culori',
    query: labelsOf('ro', COLOURS, { minSitelinks: 8, sub: true }),
  },
];

/**
 * A label as a player would write it: a disambiguation in parentheses or after a comma is dropped
 * ("Viby, Sollentuna" → "Viby"), labels that are scientific names or ids are rejected.
 */
export function cleanLabel(label: string): string | null {
  const t = label
    .replace(/\s*\(.*$/, '')
    .replace(/,.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t === '' || /^Q\d+$/.test(t) || /\d/.test(t) || t.split(' ').length > 4) return null;
  return t;
}

/** Romanian water names often carry a generic word ("Lacul Sevan"); players write just "Sevan". */
const GENERIC_PREFIX = /^(?:Lacul|Râul|Pârâul|Golful|Strâmtoarea) (\p{Lu}.{2,})$/u;

/** The label, plus its bare name when it starts with a generic water word. */
export function withBareName(label: string): string[] {
  const bare = GENERIC_PREFIX.exec(label)?.[1];
  return bare === undefined ? [label] : [label, bare];
}

/** The generated file: header with the recorded query and date, then the clean labels. */
export function renderWdList(list: WdList, labels: readonly string[], retrieved: string): string {
  const clean = [
    ...new Set(
      labels
        .map(cleanLabel)
        .filter((l): l is string => l !== null)
        .flatMap(withBareName),
    ),
  ].sort();
  return (
    [
      `# ${list.about}: Wikidata labels (CC0), retrieved ${retrieved} (BJ-422).`,
      '# Generated by `npm run wd-lists -w @bokstavsjakt/pipeline` with this query:',
      ...list.query.split('\n').map((l) => `#   ${l}`),
      ...clean,
    ].join('\n') + '\n'
  );
}

/** The query recorded in a generated file's header. */
export function recordedQuery(text: string): string {
  return text
    .split('\n')
    .filter((l) => l.startsWith('#   '))
    .map((l) => l.slice(4))
    .join('\n');
}

/** Provenance for a generated list (`<list>.meta.json`). */
export function wdListMeta(list: WdList, retrieved: string): Record<string, string> {
  return {
    source: `Wikidata labels: ${list.about} (query recorded in pipeline/seed/${list.lang}/${list.list}.txt, BJ-422), CC0`,
    licence: 'CC0-1.0',
    url: 'https://www.wikidata.org',
    retrieved,
  };
}
