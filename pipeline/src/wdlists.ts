// Recorded Wikidata seed lists (BJ-422). Each entry's SPARQL query is written into the header of
// its generated `seed/<lang>/<list>.txt`, so a list can be re-run and reviewed; `npm run
// wd-lists -w @bokstavsjakt/pipeline` refreshes them all (network). Only classes whose members are
// clean answers are used (places, waters, dog breeds, sports, colours); noisy classes such as
// food or clothing stay hand-made.

import { BUNDLE_LANGS, pipelineCountry, type BundleLang } from './bundle';
import type { CountryWdList } from './country';
import { inScript } from './names';
import { LATIN_NAME_ENDINGS } from './queries';
import { WIKIDATA_ENDPOINT, sparqlLabels, type FetchLike, type RetryOptions } from './wikidata';

export interface WdList extends CountryWdList {
  readonly lang: BundleLang;
  /** The country's generic words whose bare names are added too (default none). */
  readonly barePrefixes?: readonly string[];
  /** The country's endings of a Latin name, for taxon lists (default `LATIN_NAME_ENDINGS`). */
  readonly latinNameEndings?: readonly string[];
  /** The country's `labelScript`: labels in another script are dropped (default: none). */
  readonly script?: string;
  /** The country's `skipPrefixes`: labels that start with one are dropped (default none). */
  readonly skipPrefixes?: readonly string[];
}

/** QLever's Wikidata endpoint, for the taxon lists. */
export const QLEVER_ENDPOINT = 'https://qlever.dev/api/wikidata';

/** The recorded lists of every country, from the country modules (`countries/<code>.ts`). */
export const WD_LISTS: readonly WdList[] = BUNDLE_LANGS.flatMap((lang) => {
  const country = pipelineCountry(lang);
  const barePrefixes = country.barePrefixes ?? [];
  const latinNameEndings = country.latinNameEndings ?? LATIN_NAME_ENDINGS;
  const extra = {
    ...(country.labelScript === undefined ? {} : { script: country.labelScript }),
    ...(country.skipPrefixes === undefined ? {} : { skipPrefixes: country.skipPrefixes }),
  };
  return country.wdLists.map((list) => ({
    lang,
    ...list,
    barePrefixes,
    latinNameEndings,
    ...extra,
  }));
});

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

const literal = (words: readonly string[]): string =>
  words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

/**
 * The label, plus its bare name when it starts with one of the country's generic words
 * (`barePrefixes`): Romanian water names often carry one ("Lacul Sevan"), players write "Sevan".
 */
export function withBareName(label: string, prefixes: readonly string[] = []): string[] {
  if (prefixes.length === 0) return [label];
  const bare = new RegExp(`^(?:${literal(prefixes)}) (\\p{Lu}.{2,})$`, 'u').exec(label)?.[1];
  return bare === undefined ? [label] : [label, bare];
}

/**
 * A Latin binomial such as "Gallus lafayetii": a Wikipedia title that is a synonym of the
 * scientific name rather than a name in the country's language. `endings` are the endings of the
 * species word that count (the country's `latinNameEndings`); none turns the check off.
 */
export function isLatinName(
  label: string,
  endings: readonly string[] = LATIN_NAME_ENDINGS,
): boolean {
  if (endings.length === 0) return false;
  return new RegExp(`^[A-Z][a-z]+ [a-z]+(?:${literal(endings)})$`).test(label);
}

/**
 * The labels plus the first word of multi-word labels that at least `min` labels start with
 * (`CountryWdList.headWords`): a capitalised word of three letters or more that is not already a
 * label ("Lew afrykański", "Lew azjatycki", "Lew berberyjski" → "Lew").
 */
export function withHeadWords(labels: readonly string[], min: number): string[] {
  const known = new Set(labels.map((l) => l.toLowerCase()));
  const heads = new Map<string, number>();
  for (const label of labels) {
    const [head, ...rest] = label.split(' ') as [string, ...string[]];
    if (rest.length > 0 && /^\p{Lu}\p{Ll}{2,}$/u.test(head))
      heads.set(head, (heads.get(head) ?? 0) + 1);
  }
  const added = [...heads]
    .filter(([head, n]) => n >= min && !known.has(head.toLowerCase()))
    .map(([head]) => head);
  return [...labels, ...added];
}

/**
 * True when a clean label ships in the list: not a Latin name of a taxon, in the country's script
 * (when it has one) and not an administrative unit (`skipPrefixes`).
 */
function keepLabel(label: string, list: WdList): boolean {
  if (list.taxa === true && isLatinName(label, list.latinNameEndings)) return false;
  if (list.script !== undefined && !inScript(list.script).test(label)) return false;
  return !(list.skipPrefixes ?? []).some((p) => label === p || label.startsWith(`${p} `));
}

/** The endpoint a list is recorded from unless that one fails: QLever for taxa, else Wikidata. */
const firstEndpoint = (list: WdList): string =>
  list.taxa === true ? QLEVER_ENDPOINT : WIKIDATA_ENDPOINT;

/**
 * The generated file: header with the recorded query, the date and (when it is not the Wikidata
 * Query Service) the endpoint that answered, then the clean labels.
 */
export function renderWdList(
  list: WdList,
  labels: readonly string[],
  retrieved: string,
  endpoint: string = firstEndpoint(list),
): string {
  const kept = labels.map(cleanLabel).filter((l): l is string => l !== null && keepLabel(l, list));
  const clean = [
    ...new Set(
      (list.headWords === undefined ? kept : withHeadWords(kept, list.headWords)).flatMap((l) =>
        withBareName(l, list.barePrefixes),
      ),
    ),
  ].sort();
  const on = endpoint === WIKIDATA_ENDPOINT ? '' : ` on QLever (${endpoint})`;
  return (
    [
      `# ${list.about}: Wikidata labels (CC0), retrieved ${retrieved} (${list.story ?? 'BJ-422'}).`,
      ...(list.headWords === undefined
        ? []
        : [
            `# Plus the first word of a multi-word label when at least ${list.headWords} labels start with it.`,
          ]),
      `# Generated by \`npm run wd-lists -w @bokstavsjakt/pipeline\` with this query${on}:`,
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

/**
 * Provenance for a generated list (`<list>.meta.json`). `endpoint` is the SPARQL endpoint that
 * answered; the runner always records it.
 */
export function wdListMeta(
  list: WdList,
  retrieved: string,
  endpoint?: string,
): Record<string, string> {
  return {
    source: `Wikidata labels: ${list.about} (query recorded in pipeline/seed/${list.lang}/${list.list}.txt, ${list.story ?? 'BJ-422'}), CC0`,
    licence: 'CC0-1.0',
    url: 'https://www.wikidata.org',
    retrieved,
    ...(endpoint === undefined ? {} : { endpoint }),
  };
}

/** QLever knows no prefixes by itself; the Wikidata Query Service does. */
const QLEVER_PREFIXES = [
  'PREFIX wd: <http://www.wikidata.org/entity/>',
  'PREFIX wdt: <http://www.wikidata.org/prop/direct/>',
  'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
  'PREFIX wikibase: <http://wikiba.se/ontology#>',
].join('\n');

/**
 * Where a list's query runs, in the order tried, with the query as that endpoint needs it. Taxon
 * lists run on QLever first (the taxonomy walk often times out on the Wikidata Query Service) and
 * fall back to the official Wikidata Query Service. The other lists run on the Wikidata Query
 * Service and fall back to QLever when it stays busy or times out.
 */
export function listEndpoints(list: WdList): { endpoint: string; query: string }[] {
  const wdqs = { endpoint: WIKIDATA_ENDPOINT, query: list.query };
  const qlever = {
    endpoint: QLEVER_ENDPOINT,
    // A taxon query declares its own prefixes.
    query: list.taxa === true ? list.query : `${QLEVER_PREFIXES}\n${list.query}`,
  };
  return list.taxa === true ? [qlever, wdqs] : [wdqs, qlever];
}

/** A list as recorded now: the two files to write and where the labels came from. */
export interface RecordedList {
  /** `seed/<lang>/<list>.txt` */
  readonly text: string;
  /** `seed/<lang>/<list>.meta.json` */
  readonly meta: Record<string, string>;
  /** Labels the endpoint returned (before cleaning). */
  readonly labels: number;
  readonly endpoint: string;
}

/**
 * Runs a list's recorded query: each endpoint of `listEndpoints` in turn, each with retry and
 * back-off (`sparqlLabels`). Throws when none of them answers.
 */
export async function recordWdList(
  list: WdList,
  retrieved: string,
  fetchImpl: FetchLike,
  options: RetryOptions = {},
): Promise<RecordedList> {
  const failures: string[] = [];
  for (const { endpoint, query } of listEndpoints(list)) {
    try {
      const labels = await sparqlLabels(endpoint, query, fetchImpl, options);
      return {
        text: renderWdList(list, labels, retrieved, endpoint),
        meta: wdListMeta(list, retrieved, endpoint),
        labels: labels.length,
        endpoint,
      };
    } catch (err) {
      failures.push((err as Error).message);
    }
  }
  throw new Error(`${list.lang}/${list.list}: ${failures.join('; ')}`);
}
