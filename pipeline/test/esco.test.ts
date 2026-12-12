import type { ImportContext } from '../src/country';
import { ESCO_SEARCH, escoLabels, escoOccupations } from '../src/esco';

type Get = ImportContext['get'];

const record = (n: number) => ({
  uri: `occ/${n}`,
  title: `title ${n}`,
  preferredLabel: { hu: `foglalkozás ${n}`, en: `job ${n}` },
  alternativeLabel: n % 2 === 0 ? { hu: [`más ${n}`] } : {},
});

/**
 * A fake ESCO search over `total` records. Full pages that contain a record of `broken` fail
 * (as the API answers HTTP 500); the short search serves every record (title only).
 */
function fakeEsco(total: number, broken: readonly number[]): { get: Get; urls: string[] } {
  const urls: string[] = [];
  const get: Get = async (url, valid = () => true) => {
    urls.push(url);
    const q = new URL(url).searchParams;
    const limit = Number(q.get('limit'));
    const full = q.get('full') === 'true';
    const start = full ? Number(q.get('offset')) * limit : Number(q.get('offset'));
    const ids = Array.from({ length: limit }, (_, i) => start + i).filter((n) => n < total);
    if (full && ids.some((n) => broken.includes(n))) throw new Error(`${url}: HTTP 500`);
    const results = ids.map((n) =>
      full ? record(n) : { uri: `occ/${n}`, title: `title ${n}`, preferredLabel: undefined },
    );
    const bytes = Buffer.from(JSON.stringify({ total, _embedded: { results } }));
    if (!valid(bytes)) throw new Error('invalid');
    return bytes;
  };
  return { get, urls };
}

describe('ESCO occupations (BJ-414 call, BJ-439)', () => {
  it('reads every record in pages whose offset is a page index', async () => {
    const { get, urls } = fakeEsco(10, []);
    const occupations = await escoOccupations(get, 'hu', 4);
    expect(occupations.map((o) => o.uri)).toEqual(Array.from({ length: 10 }, (_, n) => `occ/${n}`));
    expect(occupations[2]).toEqual({
      uri: 'occ/2',
      preferred: 'foglalkozás 2',
      alternative: ['más 2'],
    });
    expect(occupations[3]?.alternative).toEqual([]);
    expect(urls[0]).toBe(`${ESCO_SEARCH}?language=hu&type=occupation&limit=1&offset=0`);
    expect(urls.slice(1)).toEqual(
      [0, 1, 2].map(
        (p) => `${ESCO_SEARCH}?language=hu&type=occupation&full=true&limit=4&offset=${p}`,
      ),
    );
  });

  it('splits a page the API cannot serve and takes a broken record from the short search', async () => {
    const { get } = fakeEsco(8, [5]);
    const occupations = await escoOccupations(get, 'hu', 4);
    expect(occupations.map((o) => o.uri)).toEqual(Array.from({ length: 8 }, (_, n) => `occ/${n}`));
    expect(occupations[5]).toEqual({ uri: 'occ/5', preferred: 'title 5', alternative: [] });
    expect(occupations[4]?.preferred).toBe('foglalkozás 4');
  });

  it('refuses an answer that is not a search page', async () => {
    const get: Get = async (_url, valid = () => true) => {
      for (const body of ['<html>busy</html>', '{"total":1}']) {
        expect(valid(Buffer.from(body))).toBe(false);
      }
      throw new Error('stop');
    };
    await expect(escoOccupations(get, 'hu')).rejects.toThrow('stop');
  });

  it('turns labels into forms: "/" separates two, punctuation marks a description', () => {
    expect(
      escoLabels([
        {
          uri: 'a',
          preferred: 'asztalos/asztalosnő',
          alternative: ['bútorasztalos', 'vezető, egyéb'],
        },
        { uri: 'b', preferred: 'szakács: konyha', alternative: [' pék '] },
      ]),
    ).toEqual(['asztalos', 'asztalosnő', 'bútorasztalos', 'pék']);
  });
});
