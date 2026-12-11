// Romanian first names from Wikidata bearer counts (BJ-408). The counts file records both
// queries; a name ships when at least MIN_BEARERS people from Romania or Moldova born since 1975
// carry it, which drops one-off foreign names (Júnior, Collins, Lee) and surnames entered as
// given names.

/** Fewest Romanian/Moldovan bearers (born 1975 or later) a Wikidata given name needs. */
export const MIN_BEARERS = 2;

export interface BearerCount {
  readonly name: string;
  /** Bearers born 1985 or later (the first query). */
  readonly born1985: number;
  /** Bearers born 1975 or later (the second, wider query). */
  readonly born1975: number;
}

const ROW = /^([^\t]+)\t(\d+)\t(\d+)$/;
/** Latin letters (with diacritics), spaces, hyphens and apostrophes: typeable on a Romanian keyboard. */
const LATIN = /^\p{Script=Latin}[\p{Script=Latin}\p{M} '’-]*$/u;

/** Parses `name<TAB>born_1985<TAB>born_1975` rows; `#` lines and the column header are skipped. */
export function parseBearerCounts(tsv: string): BearerCount[] {
  const byName = new Map<string, BearerCount>();
  tsv.split(/\r?\n/).forEach((line, i) => {
    if (line.trim() === '' || line.startsWith('#') || line.startsWith('name\t')) return;
    const row = ROW.exec(line);
    if (!row) throw new Error(`bearer counts line ${i + 1}: expected name, born_1985, born_1975`);
    const [, name, a, b] = row as unknown as [string, string, string, string];
    const prev = byName.get(name);
    byName.set(name, {
      name,
      born1985: Math.max(Number(a), prev?.born1985 ?? 0),
      born1975: Math.max(Number(b), prev?.born1975 ?? 0),
    });
  });
  return [...byName.values()];
}

/** The names that ship: Latin script and at least `min` bearers, in code-point order. */
export function namesFromCounts(tsv: string, min = MIN_BEARERS): string[] {
  return parseBearerCounts(tsv)
    .filter((c) => c.born1975 >= min && LATIN.test(c.name))
    .map((c) => c.name)
    .sort(); // names are unique, so UTF-16 order is a total order
}

/** The seed list file: header comments, then one name per line. */
export function renderNameList(names: readonly string[], header: readonly string[]): string {
  return [...header, ...names].join('\n') + '\n';
}
