// Parsers for the files official publishers use (BJ-439): the HTML text and tables of a law, an
// Excel workbook (.xlsx) of a statistics office, and the cleaning rule every imported list goes
// through. Nothing here knows a country; the country's importers (`countries/<code>-sources.ts`)
// combine them. Downloaded files are data: they are parsed, never run.

import { inflateRawSync } from 'node:zlib';

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** HTML character references (`&amp;`, `&#337;`, `&#x151;`) as text; unknown ones stay. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/giu, (whole, ref: string) => {
    if (!ref.startsWith('#')) return ENTITIES[ref.toLowerCase()] ?? whole;
    const hex = ref[1] === 'x' || ref[1] === 'X';
    const cp = Number.parseInt(ref.slice(hex ? 2 : 1), hex ? 16 : 10);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : whole;
  });
}

/** The visible text of an HTML fragment: no scripts, styles or tags; one space between words; NFC. */
export function htmlText(html: string): string {
  return decodeEntities(
    html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/giu, ' ').replace(/<[^>]*>/gu, ' '),
  )
    .replace(/\s+/gu, ' ')
    .trim()
    .normalize('NFC');
}

/** The rows of every table in an HTML fragment, each row as the text of its cells. */
export function htmlTableRows(html: string): string[][] {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/giu)].map((row) =>
    [...(row[1] as string).matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/giu)].map((cell) =>
      htmlText(cell[1] as string),
    ),
  );
}

/** The files of a ZIP archive (an .xlsx is one) by name; read only when asked for. */
function zipReader(zip: Buffer): (name: string) => Buffer | undefined {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a ZIP archive');
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    entries.set(name, {
      method: zip.readUInt16LE(at + 10),
      size: zip.readUInt32LE(at + 20),
      offset: zip.readUInt32LE(at + 42),
    });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return (name) => {
    const entry = entries.get(name);
    if (entry === undefined) return undefined;
    const start =
      entry.offset + 30 + zip.readUInt16LE(entry.offset + 26) + zip.readUInt16LE(entry.offset + 28);
    const data = zip.subarray(start, start + entry.size);
    if (entry.method === 0) return data;
    if (entry.method === 8) return inflateRawSync(data);
    throw new Error(`${name}: unsupported ZIP compression ${entry.method}`);
  };
}

/** The text of the `<t>` elements of an XML fragment, joined (a shared string may have runs). */
const xmlTexts = (xml: string): string =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gu)]
    .map((m) => decodeEntities(m[1] as string))
    .join('');

/** Column index of a cell reference: `A7` → 0, `AB12` → 27. */
function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of /^[A-Z]+/u.exec(ref)?.[0] ?? '') n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/**
 * The cells of one worksheet of an .xlsx workbook as text, row by row (`sheet` counts from 1 in
 * the order of `xl/worksheets/sheet<n>.xml`). Shared and inline strings are resolved; numbers
 * stay as written; empty cells are ''.
 */
export function xlsxSheetRows(xlsx: Buffer, sheet: number): string[][] {
  const read = zipReader(xlsx);
  const xml = read(`xl/worksheets/sheet${sheet}.xml`)?.toString('utf8');
  if (xml === undefined) throw new Error(`workbook has no sheet ${sheet}`);
  const shared = [
    ...(read('xl/sharedStrings.xml')?.toString('utf8') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/gu),
  ].map((m) => xmlTexts(m[1] as string));
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gu)].map((row) => {
    const cells: string[] = [];
    for (const cell of (row[1] as string).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gu)) {
      const attrs = cell[1] as string;
      const body = cell[2] ?? '';
      const type = /\bt="([^"]*)"/u.exec(attrs)?.[1];
      const value = decodeEntities(/<v>([\s\S]*?)<\/v>/u.exec(body)?.[1] ?? '');
      const text =
        type === 's'
          ? (shared[Number(value)] ?? '')
          : type === 'inlineStr'
            ? xmlTexts(body)
            : value;
      const column = columnIndex(/\br="([^"]*)"/u.exec(attrs)?.[1] ?? '');
      while (cells.length < column) cells.push('');
      cells[column < 0 ? cells.length : column] = text;
    }
    return cells;
  });
}

/** How an imported list is cleaned (`cleanEntries`). */
export interface CleanOptions {
  /** Locale for de-duplication (case-insensitive) and sorting, e.g. `hu-HU`. */
  readonly locale: string;
  /** Most words an entry may have (default 4, as the Wikidata lists). */
  readonly maxWords?: number;
  /** Most characters an entry may have (default no limit). */
  readonly maxLength?: number;
  /** Drop what follows a comma ("Viby, Sollentuna" → "Viby"); default false. */
  readonly stripComma?: boolean;
  /** Entries to leave out, e.g. ditches in a list of waters. */
  readonly exclude?: RegExp;
  /** Unicode script of the entries (default `Latin`); others are dropped. */
  readonly script?: string;
}

/**
 * An imported list as players write its entries: NFC, single spaces, a trailing disambiguation
 * in parentheses removed; entries with digits, brackets or another script, too long ones and
 * excluded ones dropped; duplicates (ignoring case) removed; sorted in the locale's order.
 */
export function cleanEntries(raw: readonly string[], options: CleanOptions): string[] {
  const { locale, maxWords = 4, maxLength = Infinity, stripComma = false, exclude } = options;
  const letters = new RegExp(`^[\\p{Script=${options.script ?? 'Latin'}}\\p{M} .'’\\-–/&!]+$`, 'u');
  const seen = new Map<string, string>();
  for (const item of raw) {
    let s = item.normalize('NFC').replace(/\s+/gu, ' ').trim();
    s = s.replace(/\s*\([^()]*\)$/u, '').trim();
    if (stripComma) s = s.replace(/,.*$/u, '').trim();
    if (s === '' || /[\d()[\]{}<>]/u.test(s) || !letters.test(s)) continue;
    if (s.split(' ').length > maxWords || [...s].length > maxLength) continue;
    if (exclude?.test(s) === true) continue;
    const key = s.toLocaleLowerCase(locale);
    if (!seen.has(key)) seen.set(key, s);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, locale));
}

/**
 * Everyday words derived from species names (BJ-439): the last word of a multi-word name
 * ("szürke farkas" → "farkas") when at least `min` different names end in it. Words with one of
 * the `skip` endings (group names such as "-félék") are left out. Lower-case, sorted.
 */
export function headWords(
  names: readonly string[],
  options: { readonly min: number; readonly locale: string; readonly skip?: readonly string[] },
): string[] {
  const counts = new Map<string, number>();
  const distinct = new Set(
    names.map((n) => n.normalize('NFC').trim().toLocaleLowerCase(options.locale)),
  );
  for (const name of distinct) {
    const words = name.split(/\s+/u);
    const head = words[words.length - 1] as string;
    if (words.length < 2 || [...head].length < 2) continue;
    if ((options.skip ?? []).some((ending) => head.endsWith(ending))) continue;
    counts.set(head, (counts.get(head) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= options.min)
    .map(([word]) => word)
    .sort((a, b) => a.localeCompare(b, options.locale));
}
