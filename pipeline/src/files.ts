// Seed lists made from downloaded files (BJ-431): a statistics office's code list (CSV), a map
// service's attribute table (JSON), a SPARQL answer (TSV), a GeoPackage (SQLite) or ESCO's JSON,
// and lists derived from other seed lists (the head word of "Učitel základní školy"). A country
// declares them as data in `fileLists` (`countries/<code>.ts`); `npm run file-lists -w
// @bokstavsjakt/pipeline -- <code> --raw <dir>` reads the downloaded files and writes
// `seed/<code>/<list>.txt` and `<list>.meta.json`. The downloads stay outside the repository; the
// header of each list names the file, where it was downloaded and the rule that made the list.

import { BUNDLE_LANGS, pipelineCountry, type BundleLang } from './bundle';
import type { CountryFileList, DerivedSource, FileSource, RowFilter } from './country';

/** A file list of one country. */
export interface FileList extends CountryFileList {
  readonly lang: BundleLang;
}

/** The file lists of every country, from the country modules, in their declared order. */
export const FILE_LISTS: readonly FileList[] = BUNDLE_LANGS.flatMap((lang) =>
  (pipelineCountry(lang).fileLists ?? []).map((list) => ({ lang, ...list })),
);

/** One row of a downloaded table: column → cell. */
export type Row = Readonly<Record<string, unknown>>;

/** How the runner reaches the downloads and the country's seed lists. */
export interface FileReader {
  /** A downloaded file as UTF-8 text (path below the download directory). */
  text(file: string): string;
  /** The given columns of every row of `table` in an SQLite file (a GeoPackage). */
  sqlite(file: string, table: string, columns: readonly string[]): Row[];
  /** The entries of `seed/<code>/<list>.txt`. */
  seed(list: string): string[];
}

/** Parses RFC 4180 CSV with a header line into rows. */
export function parseCsv(text: string): Row[] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] as string;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      record.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      record.push(cell);
      records.push(record);
      record = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || record.length > 0) {
    record.push(cell);
    records.push(record);
  }
  const [header = [], ...rows] = records.filter((r) => !(r.length === 1 && r[0] === ''));
  return rows.map((r) => Object.fromEntries(header.map((h, c) => [h, r[c] ?? ''])));
}

/**
 * One cell of a SPARQL TSV answer as plain text: `"Kábul"@cs` → `Kábul`, `<iri>` → `iri`, with
 * `\uXXXX` and `\"` escapes decoded.
 */
export function sparqlCell(raw: string): string {
  const literal = /^"(.*)"(?:@[\w-]+|\^\^<[^>]+>)?$/su.exec(raw.trim());
  if (literal) {
    return (literal[1] as string)
      .replace(/\\u([0-9A-Fa-f]{4})/g, (_m, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\(["\\])/g, '$1');
  }
  return raw.trim().replace(/^<(.*)>$/s, '$1');
}

/** Parses a SPARQL TSV answer (header `?a\t?b`) into rows keyed by variable name. */
export function parseSparqlTsv(text: string): Row[] {
  const [head = '', ...lines] = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = head.split('\t').map((h) => h.trim().replace(/^\?/, ''));
  return lines.map((line) => {
    const cells = line.split('\t');
    return Object.fromEntries(header.map((h, c) => [h, sparqlCell(cells[c] ?? '')]));
  });
}

/** Parses a JSON array of objects (a saved attribute table, ESCO's occupations). */
export function parseJsonRows(text: string): Row[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || data.some((r) => typeof r !== 'object' || r === null)) {
    throw new Error('expected a JSON array of objects');
  }
  return data as Row[];
}

const cellText = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

/** Whether a row passes every condition of `where`. */
export function rowMatches(row: Row, where: RowFilter = {}): boolean {
  return Object.entries(where).every(([column, test]) => {
    const value = cellText(row[column]);
    return Array.isArray(test)
      ? (test as readonly string[]).includes(value)
      : new RegExp((test as { pattern: string }).pattern, 'iu').test(value);
  });
}

/** The names in the given columns of a row; an array cell gives each element. */
export function rowNames(row: Row, columns: readonly string[], split?: string): string[] {
  return columns.flatMap((column) => {
    const value = row[column];
    const cells = Array.isArray(value) ? (value as unknown[]).map(cellText) : [cellText(value)];
    return cells.flatMap((cell) =>
      split === undefined ? [cell] : cell.split(new RegExp(split, 'u')).map((p) => p.trim()),
    );
  });
}

/** Rows of a file source, read in its format. */
function sourceRows(source: FileSource, reader: FileReader): Row[] {
  switch (source.format) {
    case 'csv':
      return parseCsv(reader.text(source.file));
    case 'sparql-tsv':
      return parseSparqlTsv(reader.text(source.file));
    case 'json':
      return parseJsonRows(reader.text(source.file));
    case 'sqlite':
      return reader.sqlite(source.file, source.table ?? '', [
        ...new Set([...source.columns, ...Object.keys(source.where ?? {})]),
      ]);
  }
}

/** How long and what kind of name a list keeps. */
export interface CleanRule {
  /** Most words in a name (default 4). */
  readonly maxWords?: number;
  /** Most characters in a name (default no limit). */
  readonly maxLength?: number;
}

/**
 * A name as a player writes it, or null: NFC, single spaces, a disambiguation in parentheses or
 * after a comma dropped; ids, digits, markup characters, a name without a letter and names over
 * the length rule are rejected.
 */
export function cleanName(raw: string, rule: CleanRule = {}): string | null {
  const { maxWords = 4, maxLength = Infinity } = rule;
  const t = raw
    .normalize('NFC')
    .replace(/\s*\(.*$/su, '')
    .replace(/,.*$/su, '')
    .replace(/\s+/gu, ' ')
    .trim();
  if (
    !/\p{L}/u.test(t) ||
    /^Q\d+$/.test(t) ||
    /\d/.test(t) ||
    /[[\]{}<>|=_/\\]/.test(t) ||
    t.split(' ').length > maxWords ||
    t.length > maxLength
  ) {
    return null;
  }
  return t;
}

/** Code-point order of distinct strings. */
const byCodePoint = (a: string, b: string): number => (a < b ? -1 : 1);

/** Distinct names ignoring case (the first spelling wins), in code-point order. */
export function distinctNames(names: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const name of names) if (!seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  return [...seen.values()].sort(byCodePoint);
}

const capitalise = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/**
 * The first words that at least `min` entries of several words share ("Učitel" of "Učitel
 * základní školy", "Kos" of "Kos černý"): a capitalised word of lower-case letters, longer than
 * two letters, whose next word is lower-case, that does not end like an adjective
 * (`notEndings`), is not left out by name (`except`) and is not an entry itself.
 */
export function headWords(entries: readonly string[], source: DerivedSource): string[] {
  const known = new Set(entries.map((e) => e.toLowerCase()));
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const words = entry.split(' ');
    if (words.length < 2 || (source.words !== undefined && words.length !== source.words)) {
      continue;
    }
    const [head, next] = words as [string, string];
    if (!/^\p{Ll}/u.test(next)) continue;
    counts.set(head, (counts.get(head) ?? 0) + 1);
  }
  return [...counts]
    .filter(
      ([head, n]) =>
        n >= source.min &&
        /^\p{Lu}\p{Ll}{2,}$/u.test(head) &&
        !(source.notEndings ?? []).some((end) => head.endsWith(end)) &&
        !(source.except ?? []).includes(head) &&
        !known.has(head.toLowerCase()),
    )
    .map(([head]) => head);
}

/** The names of a list before cleaning. */
export function rawNames(list: CountryFileList, reader: FileReader): string[] {
  const { source } = list;
  if (source.kind === 'derived') {
    return headWords(
      source.from.flatMap((name) => reader.seed(name)),
      source,
    );
  }
  const replace = (source.replace ?? []).map(([p, by]) => [new RegExp(p, 'u'), by] as const);
  return sourceRows(source, reader)
    .filter((row) => rowMatches(row, source.where))
    .flatMap((row) => rowNames(row, source.columns, source.split))
    .map((name) => replace.reduce((n, [p, by]) => n.replace(p, by), name))
    .map((name) => (source.capitalise === true ? capitalise(name) : name));
}

/** The clean, distinct names of a list. */
export function fileListNames(list: CountryFileList, reader: FileReader): string[] {
  return distinctNames(
    rawNames(list, reader).flatMap((name) => {
      const clean = cleanName(name, list);
      return clean === null ? [] : [clean];
    }),
  );
}

const describeFilter = (where: RowFilter = {}): string =>
  Object.entries(where)
    .map(([column, test]) =>
      Array.isArray(test)
        ? `${column} is ${(test as readonly string[]).join(' / ')}`
        : `${column} matches /${(test as { pattern: string }).pattern}/i`,
    )
    .join(' and ');

/** The rule that made a list, in words, for its header. */
export function describeRule(list: CountryFileList): string {
  const { source, maxWords = 4, maxLength } = list;
  const length = `at most ${maxWords} words${maxLength === undefined ? '' : ` and ${maxLength} characters`}`;
  if (source.kind === 'derived') {
    const shape =
      source.words === undefined ? 'entries of several words' : `${source.words}-word entries`;
    const ends = source.notEndings ?? [];
    const endings = ends.length === 0 ? '' : `, not ending in ${ends.join(' ')}`;
    const except = source.except ?? [];
    const named = except.length === 0 ? '' : `, except ${except.join(' ')}`;
    return `first words shared by at least ${source.min} ${shape} of ${source.from.join(', ')}${endings}${named}, not already an entry; ${length}`;
  }
  const where = describeFilter(source.where);
  const table = source.table === undefined ? '' : ` table ${source.table}`;
  return [
    `${source.format}${table}`,
    where === '' ? 'every row' : `rows where ${where}`,
    `names from ${source.columns.join(' + ')}${source.split === undefined ? '' : ` split at /${source.split}/`}`,
    ...(source.replace ?? []).map(([p, by]) => `replaced /${p}/ by "${by}"`),
    ...(source.capitalise === true ? ['first letter upper-cased'] : []),
    length,
  ].join('; ');
}

/** The command that writes a list. */
export const fileListCommand = (lang: string): string =>
  `npm run file-lists -w @bokstavsjakt/pipeline -- ${lang} --raw <downloads>`;

/** `seed/<code>/<list>.txt`: header with source, rule and command, then the names. */
export function renderFileList(list: FileList, names: readonly string[]): string {
  const { meta, source } = list;
  const from =
    source.kind === 'derived'
      ? `derived from the seed lists ${source.from.join(', ')}`
      : `from ${source.file}, downloaded from ${source.download}`;
  return (
    [
      `# ${list.about}: ${meta.source} (${meta.licence}), retrieved ${meta.retrieved} (${list.story ?? 'BJ-431'}).`,
      `# Generated by \`${fileListCommand(list.lang)}\` ${from}:`,
      `#   ${describeRule(list)}.`,
      ...names,
    ].join('\n') + '\n'
  );
}
