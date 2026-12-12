import { BUNDLE_LANGS, pipelineCountry } from '../src/bundle';
import {
  WIKIDATA_CLASSES,
  WIKIDATA_ENDPOINT,
  fetchWikidataLabels,
  parseSparqlLabels,
  wikidataMeta,
  wikidataQuery,
  type FetchLike,
} from '../src/wikidata';

describe('wikidataQuery', () => {
  it('asks for Swedish labels of popular instances of a class', () => {
    const q = wikidataQuery(['Q127448']);
    expect(q).toContain('VALUES ?class { wd:Q127448 }');
    expect(q).toContain('wdt:P31 ?class');
    expect(q).toContain('LANG(?label) = "sv"');
    expect(q).toContain('?links >= 5');
  });

  it('asks for Romanian labels of several classes at once (BJ-355)', () => {
    const q = wikidataQuery(['Q640364', 'Q16858213'], 'ro');
    expect(q).toContain('VALUES ?class { wd:Q640364 wd:Q16858213 }');
    expect(q).toContain('LANG(?label) = "ro"');
  });
});

describe('parseSparqlLabels', () => {
  it('extracts string labels and skips malformed bindings', () => {
    const json = {
      results: {
        bindings: [
          { label: { value: 'Lund' } },
          { label: {} },
          null,
          { label: { value: 'Ystad' } },
        ],
      },
    };
    expect(parseSparqlLabels(json)).toEqual(['Lund', 'Ystad']);
  });

  it.each([null, {}, { results: {} }, { results: { bindings: 'x' } }])('rejects %p', (json) => {
    expect(() => parseSparqlLabels(json)).toThrow(/unexpected/);
  });
});

describe('fetchWikidataLabels (no network: injected fetch)', () => {
  const ok: FetchLike = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      results: { bindings: [{ label: { value: 'Ödeshög' } }, { label: { value: 'Ale' } }] },
    }),
  });

  it('queries the endpoint and returns sorted labels', async () => {
    const calls: string[] = [];
    const spy: FetchLike = async (url, init) => {
      calls.push(url);
      expect(init.headers['User-Agent']).toMatch(/Bokstavsjakt/);
      return ok(url, init);
    };
    await expect(fetchWikidataLabels('kommun', spy)).resolves.toEqual(['Ale', 'Ödeshög']);
    expect(calls[0]?.startsWith(`${WIKIDATA_ENDPOINT}?format=json&query=`)).toBe(true);
  });

  it('fails on HTTP errors and unconfigured dictionaries', async () => {
    const bad: FetchLike = async () => ({ ok: false, status: 503, json: async () => ({}) });
    await expect(fetchWikidataLabels('kommun', bad)).rejects.toThrow(/HTTP 503/);
    await expect(fetchWikidataLabels('farg', ok)).rejects.toThrow(/no Wikidata class/);
    await expect(fetchWikidataLabels('kommun', ok, 'ro')).rejects.toThrow(/ro\/kommun/);
  });

  it('only configures classes for known CC0 sources', () => {
    expect(Object.keys(WIKIDATA_CLASSES.sv).length).toBeGreaterThan(0);
    expect(Object.keys(WIKIDATA_CLASSES.ro).sort()).toEqual(['judet', 'land', 'rumansk-ort']);
    expect(wikidataMeta('2026-12-02')).toMatchObject({
      source: 'Wikidata (Swedish labels via SPARQL)',
      licence: 'CC0-1.0',
      retrieved: '2026-12-02',
    });
    expect(wikidataMeta('2026-12-09', 'ro').source).toBe('Wikidata (Romanian labels via SPARQL)');
  });

  it('takes the classes and the language name from the country modules (BJ-425)', () => {
    for (const lang of BUNDLE_LANGS) {
      expect(WIKIDATA_CLASSES[lang]).toBe(pipelineCountry(lang).wikidataClasses);
      expect(wikidataMeta('2026-12-09', lang).source).toContain(pipelineCountry(lang).languageName);
    }
  });
});
