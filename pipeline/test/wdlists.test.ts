import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList, pipelineCountry } from '../src/bundle';
import { DICT_INPUTS } from '../src/config';
import { selectLists } from '../src/country';
import { country as ro } from '../src/countries/ro';
import { CITIES, LATIN_NAME_ENDINGS, labelsOf, taxaOf } from '../src/queries';
import { WIKIDATA_ENDPOINT, retryAfterMs, sparqlLabels, type FetchLike } from '../src/wikidata';
import {
  type WdList,
  QLEVER_ENDPOINT,
  WD_LISTS,
  listEndpoints,
  recordWdList,
  cleanLabel,
  recordedQuery,
  renderWdList,
  wdListMeta,
  isLatinName,
  withBareName,
} from '../src/wdlists';

describe('recorded Wikidata lists (BJ-422)', () => {
  it('cleans labels the way a player writes them', () => {
    expect(cleanLabel('Viby, Sollentuna')).toBe('Viby');
    expect(cleanLabel('Tappström (bostadsområde)')).toBe('Tappström');
    expect(cleanLabel('  Ume   älv ')).toBe('Ume älv');
    expect(cleanLabel('Q12345')).toBeNull();
    expect(cleanLabel('Route 66')).toBeNull();
    expect(cleanLabel('(okänd)')).toBeNull();
    expect(cleanLabel('a b c d e')).toBeNull();
  });

  it('adds the bare name of a Romanian water with a generic word', () => {
    const words = ro.barePrefixes;
    expect(withBareName('Lacul Sevan', words)).toEqual(['Lacul Sevan', 'Sevan']);
    expect(withBareName('Râul Los Angeles', words)).toEqual(['Râul Los Angeles', 'Los Angeles']);
    expect(withBareName('Marea Neagră', words)).toEqual(['Marea Neagră']);
    expect(withBareName('Lacul mic', words)).toEqual(['Lacul mic']);
    expect(withBareName('Lacul Ia', words)).toEqual(['Lacul Ia']);
  });

  it('takes the generic words from the country: none by default, any script (BJ-425)', () => {
    expect(withBareName('Lacul Sevan')).toEqual(['Lacul Sevan']);
    expect(withBareName('Lacul Sevan', [])).toEqual(['Lacul Sevan']);
    expect(withBareName('Λίμνη Βόλβη', ['Λίμνη', 'Ποταμός'])).toEqual(['Λίμνη Βόλβη', 'Βόλβη']);
    expect(withBareName('Jezioro (stare) Wigry', ['Jezioro (stare)'])).toEqual([
      'Jezioro (stare) Wigry',
      'Wigry',
    ]);
    // Only Romanian lists get the Romanian words; a country without words gets none. The same
    // holds for the label script and the skipped prefixes (BJ-435).
    for (const list of WD_LISTS) {
      const country = pipelineCountry(list.lang);
      expect(list.barePrefixes).toEqual(country.barePrefixes ?? []);
      if (list.lang === 'ro') expect(list.barePrefixes).toEqual(ro.barePrefixes);
      expect(list.script).toBe(country.labelScript);
      expect(list.skipPrefixes).toBe(country.skipPrefixes);
    }
    expect(WD_LISTS.find((l) => l.lang === 'ro')?.barePrefixes).toEqual(ro.barePrefixes);
    const [sv] = WD_LISTS as [WdList, ...WdList[]];
    expect(parseSeedList(renderWdList(sv, ['Lacul Sevan'], '2026-12-11'))).toEqual(['Lacul Sevan']);
    expect(
      parseSeedList(
        renderWdList({ ...sv, barePrefixes: ['Lacul'] }, ['Lacul Sevan'], '2026-12-11'),
      ),
    ).toEqual(['Lacul Sevan', 'Sevan']);
  });

  it('takes the endings that mark a Latin name from the country (BJ-425)', () => {
    // Polish feminine adjectives end in "a": the default endings would drop a Polish name.
    expect(isLatinName('Sosna zwyczajna')).toBe(true);
    expect(isLatinName('Sosna zwyczajna', ['us', 'um', 'ii'])).toBe(false);
    expect(isLatinName('Gallus lafayetii', ['us', 'um', 'ii'])).toBe(true);
    expect(isLatinName('Gallus lafayetii', [])).toBe(false);
    expect(LATIN_NAME_ENDINGS).toContain('ensis');
    const taxa = WD_LISTS.find((l) => l.list === 'wd-pasari') as WdList;
    expect(taxa.latinNameEndings).toBe(LATIN_NAME_ENDINGS);
    const kept = renderWdList(
      { ...taxa, latinNameEndings: ['us'] },
      ['Sosna zwyczajna', 'Lupus lupus'],
      '2026-12-11',
    );
    expect(parseSeedList(kept)).toEqual(['Sosna zwyczajna']);
    // Greek names are never Latin binomials.
    expect(isLatinName('Αγριόγατα ευρωπαϊκή')).toBe(false);
  });

  it('builds taxon queries for the Wikipedia of any language (BJ-425)', () => {
    const el = taxaOf('el', ['Q5113', 'Q1390']);
    expect(el).toContain('schema:isPartOf <https://el.wikipedia.org/>');
    expect(el).toContain('VALUES ?g { wd:Q5113 wd:Q1390 }');
    expect(taxaOf('ro', ['Q5113'])).toBe(WD_LISTS.find((l) => l.list === 'wd-pasari')?.query);
    expect(labelsOf('el', CITIES, { minSitelinks: 40 })).toContain(
      'LANG(?label) = "el" && ?s >= 40',
    );
  });

  it('selects lists by country, by name or by both', () => {
    const names = (only: string[]): string[] =>
      selectLists(WD_LISTS, only).map((l) => `${l.lang}/${l.list}`);
    expect(names([])).toHaveLength(WD_LISTS.length);
    expect(names(['wd-sport'])).toEqual(['sv/wd-sport', 'ro/wd-sport']);
    expect(names(['ro/wd-sport', 'wd-tatort'])).toEqual(['sv/wd-tatort', 'ro/wd-sport']);
    expect(names(['ro'])).toHaveLength(ro.wdLists.length);
    expect(names(['xx'])).toEqual([]);
  });

  it('recognises Latin binomials among Romanian Wikipedia titles (BJ-423)', () => {
    expect(isLatinName('Gallus lafayetii')).toBe(true);
    expect(isLatinName('Leptotyphlops bilineatus')).toBe(true);
    expect(isLatinName('Cocor canadian')).toBe(false);
    expect(isLatinName('Rață roșie')).toBe(false);
    expect(isLatinName('Dropie')).toBe(false);
  });

  it('drops Latin names from taxon lists only and records QLever as their endpoint', () => {
    const taxa = WD_LISTS.find((l) => l.list === 'wd-pasari');
    const plain = WD_LISTS.find((l) => l.list === 'wd-sport');
    if (taxa === undefined || plain === undefined) throw new Error('missing list');
    const text = renderWdList(taxa, ['Dropie', 'Gallus lafayetii'], '2026-12-11');
    expect(parseSeedList(text)).toEqual(['Dropie']);
    expect(text).toContain('(BJ-423)');
    expect(text).toContain('on QLever (https://qlever.dev/api/wikidata)');
    expect(wdListMeta(taxa, '2026-12-11').source).toContain('BJ-423');
    expect(parseSeedList(renderWdList(plain, ['Gallus lafayetii'], '2026-12-11'))).toEqual([
      'Gallus lafayetii',
    ]);
    expect(taxa.query).toContain('wdt:P171* ?g');
  });

  it('renders a sorted, unique list under a header that records the query', () => {
    const [list] = WD_LISTS as [WdList, ...WdList[]];
    const text = renderWdList(list, ['Malmö', 'Lund', 'Lund', 'Viby, Sollentuna'], '2026-12-11');
    expect(text.startsWith(`# ${list.about}: Wikidata labels (CC0), retrieved 2026-12-11`)).toBe(
      true,
    );
    expect(parseSeedList(text)).toEqual(['Lund', 'Malmö', 'Viby']);
    expect(recordedQuery(text)).toBe(list.query);
    expect(wdListMeta(list, '2026-12-11')).toMatchObject({ licence: 'CC0-1.0' });
  });

  it('builds instance, subclass, country and sitelink filters into the queries', () => {
    const byName = new Map(WD_LISTS.map((l) => [`${l.lang}/${l.list}`, l.query]));
    expect(byName.get('sv/wd-tatort')).toContain('wdt:P31 ?c; rdfs:label ?label.');
    expect(byName.get('sv/wd-sport')).toContain('wdt:P31|wdt:P279 ?c');
    expect(byName.get('ro/wd-localitati')).toContain('wdt:P17 wd:Q218');
    expect(byName.get('sv/wd-stad-varld')).toContain('?s >= 40');
  });

  describe('shipped lists', () => {
    it.each(WD_LISTS.map((l) => [`${l.lang}/${l.list}`, l] as const))(
      '%s is generated from its recorded query and used by a dictionary',
      (_, list) => {
        const dir = join(__dirname, '../seed', list.lang);
        const text = readFileSync(join(dir, `${list.list}.txt`), 'utf8');
        expect(recordedQuery(text)).toBe(list.query);
        expect(parseSeedList(text).length).toBeGreaterThan(10);
        expect(existsSync(join(dir, `${list.list}.meta.json`))).toBe(true);
        const used = Object.values(DICT_INPUTS[list.lang]).some((inputs) =>
          inputs?.includes(list.list),
        );
        expect(used).toBe(true);
      },
    );
  });
});

/** A fetch that answers from a script: one response (or error) per call, by endpoint. */
function scripted(
  answers: Record<string, (number | Error | readonly string[])[]>,
  retryAfter: string | null = null,
): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  const fetch: FetchLike = async (url) => {
    const endpoint = url.slice(0, url.indexOf('?'));
    calls.push(endpoint);
    const next = answers[endpoint]?.shift();
    if (next === undefined) throw new Error(`no answer left for ${endpoint}`);
    if (next instanceof Error) throw next;
    if (typeof next === 'number') {
      return {
        ok: false,
        status: next,
        json: async () => ({}),
        headers: { get: (name: string) => (name === 'Retry-After' ? retryAfter : null) },
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ results: { bindings: next.map((value) => ({ label: { value } })) } }),
    };
  };
  return { fetch, calls };
}

describe('the recorded-query runner (BJ-425: retry, back-off, fallback endpoint)', () => {
  const plain = WD_LISTS.find((l) => l.list === 'wd-sport') as WdList;
  const taxa = WD_LISTS.find((l) => l.list === 'wd-pasari') as WdList;

  it('retries a busy endpoint (HTTP 429, 5xx, network) with doubling waits', async () => {
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    const { fetch, calls } = scripted({
      [WIKIDATA_ENDPOINT]: [429, 503, new Error('socket hang up'), ['Fotboll']],
    });
    await expect(
      sparqlLabels(WIKIDATA_ENDPOINT, 'SELECT', fetch, { sleep, baseDelayMs: 10 }),
    ).resolves.toEqual(['Fotboll']);
    expect(calls).toHaveLength(4);
    expect(waits).toEqual([10, 20, 40]);
  });

  it('waits as long as Retry-After asks, capped, and gives up after the last attempt', async () => {
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    const { fetch } = scripted({ [WIKIDATA_ENDPOINT]: [429, 429, 429] }, '90');
    await expect(
      sparqlLabels(WIKIDATA_ENDPOINT, 'SELECT', fetch, { sleep, attempts: 3, maxDelayMs: 60_000 }),
    ).rejects.toThrow(`${WIKIDATA_ENDPOINT}: HTTP 429`);
    expect(waits).toEqual([60_000, 60_000]);
  });

  it('fails at once on a bad query (HTTP 400) and reports a thrown non-Error', async () => {
    const { fetch, calls } = scripted({ [WIKIDATA_ENDPOINT]: [400] });
    await expect(sparqlLabels(WIKIDATA_ENDPOINT, 'SELECT', fetch)).rejects.toThrow(/HTTP 400/);
    expect(calls).toHaveLength(1);
    const odd: FetchLike = async () => {
      throw 'offline';
    };
    await expect(sparqlLabels(WIKIDATA_ENDPOINT, 'SELECT', odd, { attempts: 1 })).rejects.toThrow(
      /offline/,
    );
  });

  it('uses the real timer by default', async () => {
    const { fetch } = scripted({ [WIKIDATA_ENDPOINT]: [500, ['Rugby']] });
    await expect(
      sparqlLabels(WIKIDATA_ENDPOINT, 'SELECT', fetch, { baseDelayMs: 1 }),
    ).resolves.toEqual(['Rugby']);
  });

  it('reads Retry-After in seconds or as a date', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    expect(retryAfterMs('5', now)).toBe(5000);
    expect(retryAfterMs('Sat, 12 Dec 2026 10:00:30 GMT', now)).toBe(30_000);
    expect(retryAfterMs('Sat, 12 Dec 2026 09:00:00 GMT', now)).toBe(0);
    expect(retryAfterMs('soon', now)).toBeNull();
    expect(retryAfterMs(' ', now)).toBeNull();
    expect(retryAfterMs(null)).toBeNull();
    expect(retryAfterMs(undefined)).toBeNull();
  });

  it('tries the Wikidata Query Service first and QLever (with prefixes) second', () => {
    const [first, second] = listEndpoints(plain);
    expect(first).toEqual({ endpoint: WIKIDATA_ENDPOINT, query: plain.query });
    expect(second?.endpoint).toBe(QLEVER_ENDPOINT);
    expect(second?.query.startsWith('PREFIX wd:')).toBe(true);
    expect(second?.query.endsWith(plain.query)).toBe(true);
    // Taxa: QLever first, the official Wikidata Query Service as the fallback.
    expect(listEndpoints(taxa)).toEqual([
      { endpoint: QLEVER_ENDPOINT, query: taxa.query },
      { endpoint: WIKIDATA_ENDPOINT, query: taxa.query },
    ]);
  });

  it('records the endpoint that answered, in the header and in the meta file', async () => {
    const sleep = (): Promise<void> => Promise.resolve();
    const { fetch, calls } = scripted({
      [WIKIDATA_ENDPOINT]: [429, 429],
      [QLEVER_ENDPOINT]: [['Fotboll', 'Handboll']],
    });
    const recorded = await recordWdList(plain, '2026-12-12', fetch, { sleep, attempts: 2 });
    expect(calls).toEqual([WIKIDATA_ENDPOINT, WIKIDATA_ENDPOINT, QLEVER_ENDPOINT]);
    expect(recorded.endpoint).toBe(QLEVER_ENDPOINT);
    expect(recorded.labels).toBe(2);
    expect(recorded.meta).toMatchObject({ endpoint: QLEVER_ENDPOINT, retrieved: '2026-12-12' });
    expect(recorded.text).toContain(`on QLever (${QLEVER_ENDPOINT})`);
    expect(recordedQuery(recorded.text)).toBe(plain.query);
    expect(parseSeedList(recorded.text)).toEqual(['Fotboll', 'Handboll']);

    const taxon = await recordWdList(
      taxa,
      '2026-12-12',
      scripted({ [QLEVER_ENDPOINT]: [400], [WIKIDATA_ENDPOINT]: [['Dropie']] }).fetch,
      { sleep },
    );
    expect(taxon.meta).toMatchObject({ endpoint: WIKIDATA_ENDPOINT });
    expect(taxon.text).not.toContain('on QLever');
  });

  it('fails with the reason of every endpoint when none answers', async () => {
    const { fetch } = scripted({ [WIKIDATA_ENDPOINT]: [404], [QLEVER_ENDPOINT]: [404] });
    await expect(recordWdList(plain, '2026-12-12', fetch)).rejects.toThrow(
      `${plain.lang}/${plain.list}: ${WIKIDATA_ENDPOINT}: HTTP 404; ${QLEVER_ENDPOINT}: HTTP 404`,
    );
  });
});
