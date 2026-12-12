// SPARQL builders and Wikidata classes shared by the country modules (`countries/<code>.ts`) for
// their recorded lists (BJ-422, BJ-423). Nothing here knows a country; this file imports no
// pipeline module, so a country module can import it without a cycle.

/**
 * Names in `lang` of species and genera under the taxa `groups`: the titles of their articles in
 * that language's Wikipedia (`<lang>.wikipedia.org`) where those differ from the scientific name.
 */
export function taxaOf(lang: string, groups: readonly string[]): string {
  return [
    'PREFIX wd: <http://www.wikidata.org/entity/>',
    'PREFIX wdt: <http://www.wikidata.org/prop/direct/>',
    'PREFIX schema: <http://schema.org/>',
    'SELECT DISTINCT ?label WHERE {',
    ` VALUES ?g { ${groups.map((c) => `wd:${c}`).join(' ')} }`,
    ' VALUES ?rank { wd:Q7432 wd:Q34740 }',
    ' ?i wdt:P171* ?g; wdt:P105 ?rank; wdt:P225 ?s.',
    ` ?a schema:about ?i; schema:isPartOf <https://${lang}.wikipedia.org/>; schema:name ?label.`,
    ' FILTER(LCASE(STR(?label)) != LCASE(STR(?s)) && !CONTAINS(STR(?label), "("))',
    '}',
  ].join('\n');
}

/** Labels in `lang` of items that are instances (or, with `sub`, direct subclasses) of `classes`. */
export function labelsOf(
  lang: string,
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

/** river, lake, reservoir */
export const WATERS_LOCAL = ['Q4022', 'Q23397', 'Q131681'];
/** river, lake, sea, bay, strait, ocean */
export const WATERS_WORLD = ['Q4022', 'Q23397', 'Q165', 'Q39594', 'Q37901', 'Q9430'];
/** city, big city, million city, town */
export const CITIES = ['Q515', 'Q1549591', 'Q1637706', 'Q3957'];
/** sport, type of sport, team sport, individual sport */
export const SPORTS = ['Q349', 'Q31629', 'Q216048', 'Q2755547'];
/** colour, shade of a colour */
export const COLOURS = ['Q1075', 'Q14943'];
/** dog breed */
export const DOG_BREEDS = ['Q39367'];

/**
 * Endings of the species word of a Latin binomial ("Gallus lafayetii"). A country whose own
 * two-word names end like this (Polish "Sosna zwyczajna") sets `latinNameEndings` to fewer.
 */
export const LATIN_NAME_ENDINGS: readonly string[] = [
  'us',
  'um',
  'a',
  'ae',
  'is',
  'i',
  'es',
  'ensis',
  'oides',
  'ops',
  'on',
  'ax',
  'ix',
  'ex',
];
