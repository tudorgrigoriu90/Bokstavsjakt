// The formats of `ImportFormat` (country.ts): how one publisher file becomes the lines of a seed
// list (BJ-427). Pure functions of the file bytes; the country module chooses the options.

import type { ImportFormat } from '../country';
import { xlsxRows, xlsxSheetNames } from './xlsx';
import { readZip, zipEntry } from './zip';

const decoder = new TextDecoder('utf-8');
/** UTF-8 text without a byte-order mark, in NFC. */
export const utf8 = (bytes: Uint8Array): string =>
  decoder
    .decode(bytes)
    .replace(/^\uFEFF/, '')
    .normalize('NFC');

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Names as a player writes them: NFC, single spaces, a trailing "(…)" explanation dropped, no
 * digits or brackets, at most `maxWords` words; one spelling per name (case ignored, the first in
 * code-point order wins), sorted by code point.
 */
export function cleanNames(raw: readonly string[], maxWords = 4): string[] {
  const byKey = new Map<string, string>();
  const names = raw
    .map((s) =>
      s
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\s*\([^()]*\)$/, '')
        .replace(/\*+/g, '')
        .trim(),
    )
    .filter((s) => s !== '' && !/[\d()[\]{}]/.test(s) && s.split(' ').length <= maxWords)
    .sort(byCodePoint);
  for (const name of names) {
    const key = name.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()].sort(byCodePoint);
}

/** Rows of a `;`-separated table with a header line, as header name → cell. */
function table(csv: string, separator: string): Record<string, string>[] {
  const [head = '', ...lines] = csv.split(/\r?\n/).filter((l) => l.trim() !== '');
  const columns = head.split(separator);
  return lines.map((line) => {
    const cells = line.split(separator);
    return Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? '']));
  });
}

/** A cell of a row by its column name, trimmed; "" when the file has no such column. */
const col = (row: Record<string, string>, column: string): string => (row[column] ?? '').trim();

/** Rows of a sheet as header name → cell, from its first row. */
function sheetTable(rows: readonly (readonly string[])[]): Record<string, string>[] {
  const [head = [], ...body] = rows;
  return body.map((cells) => Object.fromEntries(head.map((c, i) => [c.trim(), cells[i] ?? ''])));
}

/**
 * "JAN-PAWEŁ" → "Jan-Paweł": lower case, then upper case after a start, space, hyphen or
 * apostrophe; "ALİ" → "Ali".
 */
export function titleCase(name: string, locale: string): string {
  return (
    name
      .toLocaleLowerCase(locale)
      // A Turkish dotted capital İ lower-cases to "i" plus a combining dot outside Turkish.
      .replace(/i\u0307/g, 'i')
      .replace(
        /(^|[\s'’-])(\p{L})/gu,
        (_, before: string, letter: string) => before + letter.toLocaleUpperCase(locale),
      )
  );
}

const PESEL_HEADER = 'IMIĘ_PIERWSZE,PŁEĆ,LICZBA_WYSTĄPIEŃ';
const PESEL_ROW = /^"?(.*?)"?,(MĘŻCZYZNA|KOBIETA),(\d+)$/;

/**
 * First names of the PESEL register (dane.gov.pl): one CSV per sex, upper case. Returns a counts
 * table for the `names` command: `name<TAB>men<TAB>women<TAB>total`, the names with at least
 * `minBearers` bearers and `minLength` letters, most bearers first.
 */
function peselNames(
  files: readonly Uint8Array[],
  locale: string,
  minBearers: number,
  minLength: number,
): string[] {
  const counts = new Map<string, { men: number; women: number }>();
  for (const file of files) {
    const [header, ...rows] = utf8(file).split(/\r?\n/);
    if (header !== PESEL_HEADER) throw new Error(`PESEL names: unexpected header "${header}"`);
    for (const row of rows) {
      if (row.trim() === '') continue;
      const m = PESEL_ROW.exec(row);
      if (!m) throw new Error(`PESEL names: bad row "${row}"`);
      const name = titleCase((m[1] as string).trim(), locale);
      const c = counts.get(name) ?? { men: 0, women: 0 };
      if (m[2] === 'MĘŻCZYZNA') c.men += Number(m[3]);
      else c.women += Number(m[3]);
      counts.set(name, c);
    }
  }
  const rows = [...counts]
    .map(([name, c]) => ({ name, ...c, total: c.men + c.women }))
    .filter((r) => r.total >= minBearers && [...r.name.replace(/\P{L}/gu, '')].length >= minLength)
    .sort((a, b) => b.total - a.total || byCodePoint(a.name, b.name));
  return [
    'name\tmen\twomen\ttotal',
    ...rows.map((r) => `${r.name}\t${r.men}\t${r.women}\t${r.total}`),
  ];
}

/** The single CSV of a TERYT ZIP download as rows. */
const terytRows = (zip: Uint8Array): Record<string, string>[] =>
  table(utf8(zipEntry(readZip(zip), '.csv')), ';');

/** The XLSX workbook of a file that is either one or a ZIP holding one with the sheet. */
function workbook(bytes: Uint8Array, sheet: string): Uint8Array {
  const files = readZip(bytes);
  if (files.has('xl/workbook.xml')) return bytes;
  const books = [...files].filter(([name]) => name.toLowerCase().endsWith('.xlsx'));
  const book = books.find(([, b]) => xlsxSheetNames(b).includes(sheet));
  if (book === undefined) throw new Error(`no workbook with a sheet "${sheet}" in the ZIP`);
  return book[1];
}

/** The `;` or `,` separated names of a cell. */
const cellNames = (cell: string): string[] => cell.split(/[;,]/).map((s) => s.trim());

/** Paragraphs of a `pdftotext -layout` text: a line starting with `prefix` and its indented continuation. */
function paragraphs(lines: readonly string[], prefix: string): string[] {
  const found: string[] = [];
  lines.forEach((line, i) => {
    if (!line.startsWith(prefix)) return;
    let text = line.slice(prefix.length);
    for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j] as string); j++) {
      text += ` ${(lines[j] as string).trim()}`;
    }
    found.push(text.replace(/\s+/g, ' ').trim());
  });
  return found;
}

/**
 * The Polish names of an entry of the KSNG list: the `;`-separated parts that carry Polish
 * inflection ("Doha, Ad-Dauha, D. Dohy …", "Porto-Novo ndm.", "Kotonu (siedziba władz) ndm."), not
 * the names in other languages that follow them.
 */
export function ksngPolishNames(entry: string): string[] {
  return entry.split(';').flatMap((part) => {
    const inflected = /^(.*?)(?:, D\. | ndm\.)/.exec(part.trim());
    if (!inflected) return [];
    return (inflected[1] as string).split(', ').map((n) => n.replace(/\s*\([^()]*\)/g, '').trim());
  });
}

/** Index of the last line matching `pattern`, or -1. */
function lastIndex(lines: readonly string[], pattern: RegExp): number {
  for (let i = lines.length - 1; i >= 0; i--) if (pattern.test(lines[i] as string)) return i;
  return -1;
}

/**
 * The states (`pol.`) or capitals (`stol.`) of the KSNG list "Urzędowy wykaz nazw państw i
 * terytoriów niesamodzielnych", as `pdftotext -layout` prints it: the part "Państwa" up to
 * "Terytoria niesamodzielne".
 */
function ksng(text: string, part: 'states' | 'capitals'): string[] {
  const lines = text.replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').split(/\r?\n/);
  // The table of contents names the parts too; the parts themselves follow the last mention.
  const from = lastIndex(lines, /^\s+Państwa\s*$/);
  const to = lastIndex(lines, /^\s+Terytoria niesamodzielne\s*$/);
  if (from === -1 || to <= from) throw new Error('KSNG list: the part "Państwa" was not found');
  const states = lines.slice(from, to);
  if (part === 'states') {
    return paragraphs(states, 'pol. ').map((p) => ksngPolishNames(p)[0] ?? '');
  }
  return paragraphs(states, 'stol. ').flatMap((p) => ksngPolishNames(p));
}

const KZIS_STOP = /Dziennik Ustaw|Poz\. \d+|^\f|^Załącznik|^OBJAŚNIENIA|^[\p{Lu} ]{12,}$/u;

/**
 * Occupations of a classification printed as `NNNNNN Name` lines (`pdftotext -raw` of KZiS,
 * Dz.U. 2025 poz. 1534): a name wrapped onto up to two more lines is joined, a trailing
 * school-system mark "S" and catch-all "Pozostali …" groups are dropped, as are names with "/" or
 * "," and names longer than `maxWords` words.
 */
function occupationCodes(text: string, maxWords: number): string[] {
  const lines = text.split(/\r?\n/);
  const byCode = new Map<string, string>();
  lines.forEach((line, i) => {
    const m = /^(\d{6}) (\S.*)$/.exec(line);
    if (!m || byCode.has(m[1] as string)) return;
    let name = (m[2] as string).trim();
    for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
      const next = lines[j] as string;
      if (next.trim() === '' || /^\d{1,6} /.test(next) || KZIS_STOP.test(next)) break;
      name += ` ${next.trim()}`;
    }
    byCode.set(m[1] as string, name.replace(/(\p{Ll}|\))S$/u, '$1'));
  });
  return cleanNames(
    [...byCode.values()]
      .map((n) => n.replace(/\s*\([^()]*\)$/, ''))
      .filter((n) => !/^Pozostal/.test(n) && !/[/,]/.test(n)),
    maxWords,
  );
}

/** One ESCO occupation as the `esco` download keeps it (Polish fields only, BJ-427). */
export interface EscoRecord {
  readonly uri: string;
  readonly preferredLabel: string | null;
  readonly alternativeLabel: readonly string[];
}

/**
 * ESCO occupation titles (the BJ-420 rule): preferred and alternative labels split on "/", at
 * most `maxWords` words and `maxChars` characters, at least 3, no ",", ";" or ":".
 */
function escoTitles(jsonl: string, maxWords: number, maxChars: number): string[] {
  const records = jsonl
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as EscoRecord);
  const labels = records.flatMap((r) => [r.preferredLabel ?? '', ...r.alternativeLabel]);
  return cleanNames(
    labels
      .flatMap((l) => l.split('/'))
      .map((l) => l.trim())
      .filter((l) => l.length >= 3 && l.length <= maxChars && !/[,;:]/.test(l)),
    maxWords,
  );
}

/**
 * Endings of one-word adjectives (masculine dictionary form) and verbs (infinitive) in Polish: an
 * index page links them too ("alkoholowy", "piegowaty", "aportować"). Not "-eć" (łokieć, kapeć)
 * and not "-any"/"-ony" (organy, kalesony): nouns end so too.
 */
const ADJECTIVE_OR_VERB = /(?:owy|(?<![aeo])ny|ski|cki|aty|ący|ać|ić|yć|nąć)$/u;

/**
 * The links of one Wiktionary index page (`wiktionary` download: page title → links): words of up
 * to `maxWords` words and 3 letters or more, without the index's own head `words`, and, unless
 * `adjectives`, without one-word adjectives and verbs.
 */
function wiktionaryIndex(
  json: string,
  page: string,
  words: readonly string[],
  adjectives: boolean,
  maxWords: number,
): string[] {
  const links = (JSON.parse(json) as Record<string, readonly string[]>)[page];
  if (links === undefined) throw new Error(`Wiktionary download has no page "${page}"`);
  const drop = new Set(words.map((w) => w.toLowerCase()));
  return cleanNames(
    links.filter(
      (w) =>
        [...w].length >= 3 &&
        !drop.has(w.toLowerCase()) &&
        (adjectives || w.includes(' ') || !ADJECTIVE_OR_VERB.test(w)),
    ),
    maxWords,
  );
}

/** The lines of a seed list (or counts table) read from `files` the way `read` says. */
export function readImport(read: ImportFormat, files: readonly Uint8Array[]): string[] {
  const [first = new Uint8Array()] = files;
  switch (read.format) {
    case 'pesel-names':
      return peselNames(files, read.locale, read.minBearers, read.minLength);
    case 'teryt-simc':
      return cleanNames(
        terytRows(first)
          .filter((r) => read.kinds.includes(col(r, 'RM')))
          .map((r) => col(r, 'NAZWA')),
      );
    case 'teryt-terc':
      return cleanNames(
        terytRows(first)
          .filter((r) => col(r, 'NAZWA_DOD') === read.kind)
          .map((r) => col(r, 'NAZWA')),
      );
    case 'xlsx-names': {
      const { kind } = read;
      const rows = sheetTable(xlsxRows(workbook(first, read.sheet), read.sheet)).filter(
        (r) => kind === undefined || kind.kinds.includes(col(r, kind.column)),
      );
      return cleanNames(
        rows.flatMap((r) => read.names.flatMap((column) => cellNames(col(r, column)))),
        read.maxWords,
      );
    }
    case 'ksng-text':
      // State names run to six words ("Wyspy Świętego Tomasza i Książęca").
      return cleanNames(ksng(utf8(first), read.part), 6);
    case 'occupation-codes-text':
      return occupationCodes(utf8(first), read.maxWords);
    case 'esco-occupations':
      return escoTitles(utf8(first), read.maxWords, read.maxChars);
    case 'wiktionary-index':
      return wiktionaryIndex(
        utf8(first),
        read.page,
        read.words ?? [],
        read.adjectives,
        read.maxWords,
      );
  }
}
