import type { DictionaryType } from '@bokstavsjakt/content';
import type { BundleLang, SourceMeta } from './bundle';

/**
 * Optional Wikidata step (OQ-4). Runs only from the manual "Dictionaries" GitHub Actions workflow,
 * never in tests or `verify`. Wikidata data is CC0. Results are written to
 * `pipeline/.cache/wikidata/<lang>/<dict>.txt` and merged by `build --with-wikidata`.
 */
export const WIKIDATA_ENDPOINT = 'https://query.wikidata.org/sparql';

/** Per language: instance-of classes whose labels in that language feed a dictionary. */
export const WIKIDATA_CLASSES: Readonly<
  Record<BundleLang, Readonly<Partial<Record<DictionaryType, readonly string[]>>>>
> = {
  sv: {
    kommun: ['Q127448'], // municipality of Sweden
    'svensk-ort': ['Q12813115'], // urban area in Sweden (tätort)
    land: ['Q6256'], // country
    grundamne: ['Q11344'], // chemical element
    sprak: ['Q34770'], // language (limited by sitelinks below)
  },
  ro: {
    'rumansk-ort': ['Q640364', 'Q16858213'], // municipality of Romania, town in Romania
    judet: ['Q1776764'], // county of Romania
    land: ['Q6256'], // country
  },
};

/** SPARQL for labels in `lang` of items that are instances of any of `qids`, popular ones only. */
export function wikidataQuery(qids: readonly string[], lang = 'sv', minSitelinks = 5): string {
  return [
    'SELECT DISTINCT ?label WHERE {',
    `  VALUES ?class { ${qids.map((q) => `wd:${q}`).join(' ')} }`,
    '  ?item wdt:P31 ?class; rdfs:label ?label; wikibase:sitelinks ?links.',
    `  FILTER(LANG(?label) = "${lang}" && ?links >= ${minSitelinks})`,
    '}',
  ].join('\n');
}

/** Extracts labels from a SPARQL JSON response; throws on an unexpected shape. */
export function parseSparqlLabels(json: unknown): string[] {
  const bindings = (json as { results?: { bindings?: unknown } } | null)?.results?.bindings;
  if (!Array.isArray(bindings)) throw new Error('unexpected SPARQL response');
  return bindings.flatMap((b: unknown) => {
    const value = (b as { label?: { value?: unknown } } | null)?.label?.value;
    return typeof value === 'string' ? [value] : [];
  });
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export async function fetchWikidataLabels(
  dict: DictionaryType,
  fetchImpl: FetchLike,
  lang: BundleLang = 'sv',
): Promise<string[]> {
  const qids = WIKIDATA_CLASSES[lang][dict];
  if (!qids) throw new Error(`no Wikidata class configured for ${lang}/${dict}`);
  const url = `${WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(wikidataQuery(qids, lang))}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)',
    },
  });
  if (!res.ok) throw new Error(`Wikidata query for ${dict} failed with HTTP ${res.status}`);
  return parseSparqlLabels(await res.json()).sort();
}

const LANG_NAMES: Readonly<Record<BundleLang, string>> = { sv: 'Swedish', ro: 'Romanian' };

export function wikidataMeta(retrieved: string, lang: BundleLang = 'sv'): SourceMeta {
  return {
    source: `Wikidata (${LANG_NAMES[lang]} labels via SPARQL)`,
    licence: 'CC0-1.0',
    url: 'https://www.wikidata.org',
    retrieved,
  };
}
