// ESCO occupation labels (BJ-414, BJ-420, BJ-439): the European Commission's classification of
// occupations (CC BY 4.0) has preferred and alternative labels in every EU language. The search
// API is called as BJ-414 did: `search?language=<lang>&type=occupation&full=true`, in pages.

import type { ImportContext } from './country';

export const ESCO_SEARCH = 'https://ec.europa.eu/esco/api/search';

/** One occupation's labels in one language. */
export interface EscoOccupation {
  readonly uri: string;
  readonly preferred: string;
  readonly alternative: readonly string[];
}

interface SearchPage {
  total: number;
  _embedded: {
    results: {
      uri: string;
      title: string;
      preferredLabel?: Record<string, string>;
      alternativeLabel?: Record<string, string[]>;
    }[];
  };
}

const isPage = (bytes: Buffer): boolean => {
  try {
    const page = JSON.parse(bytes.toString('utf8')) as Partial<SearchPage>;
    return typeof page.total === 'number' && Array.isArray(page._embedded?.results);
  } catch {
    return false;
  }
};

/**
 * Every occupation with its labels in `lang`. The API's `offset` is a page index (`offset=2` with
 * `limit=64` starts at record 128). A page the API cannot serve in full is split in halves; a
 * single record that still fails is taken from the short search (preferred label only).
 */
export async function escoOccupations(
  get: ImportContext['get'],
  lang: string,
  pageSize = 64,
): Promise<EscoOccupation[]> {
  const search = `${ESCO_SEARCH}?language=${lang}&type=occupation`;
  const page = async (url: string): Promise<SearchPage> =>
    JSON.parse((await get(url, isPage)).toString('utf8')) as SearchPage;
  const toOccupations = (p: SearchPage): EscoOccupation[] =>
    p._embedded.results.map((r) => ({
      uri: r.uri,
      preferred: r.preferredLabel?.[lang] ?? r.title,
      alternative: r.alternativeLabel?.[lang] ?? [],
    }));
  const range = async (offset: number, limit: number): Promise<EscoOccupation[]> => {
    try {
      return toOccupations(
        await page(`${search}&full=true&limit=${limit}&offset=${offset / limit}`),
      );
    } catch {
      if (limit === 1) return toOccupations(await page(`${search}&limit=1&offset=${offset}`));
      const half = limit / 2;
      return [...(await range(offset, half)), ...(await range(offset + half, half))];
    }
  };
  const { total } = await page(`${search}&limit=1&offset=0`);
  const out: EscoOccupation[] = [];
  for (let offset = 0; offset < total; offset += pageSize)
    out.push(...(await range(offset, pageSize)));
  return out;
}

/** All labels of the occupations, a label with "/" counting as two ("asztalos/asztalosnő"). */
export const escoLabels = (occupations: readonly EscoOccupation[]): string[] =>
  occupations
    .flatMap((o) => [o.preferred, ...o.alternative])
    .flatMap((label) => label.split('/'))
    .map((label) => label.trim())
    // Labels with punctuation are descriptions, not what a player writes.
    .filter((label) => !/[,;:]/u.test(label));
