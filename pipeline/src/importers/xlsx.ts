// Cell text of one sheet of an XLSX workbook (BJ-427), for publishers that offer spreadsheets only
// (GUGiK PRNG, the Ministry of Agriculture's fish names). Reads shared and inline strings and plain
// values; formulas, styles and dates are not interpreted. Never runs anything from the file.

import { readZip } from './zip';

const decoder = new TextDecoder('utf-8');
const text = (files: ReadonlyMap<string, Uint8Array>, name: string): string | null => {
  const bytes = files.get(name);
  return bytes === undefined ? null : decoder.decode(bytes);
};

/** XML character data: the five named entities and numeric references. */
export function xmlText(raw: string): string {
  return raw.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) => {
    if (hex !== undefined) return String.fromCodePoint(parseInt(hex as string, 16));
    if (dec !== undefined) return String.fromCodePoint(parseInt(dec as string, 10));
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return named[(name as string).toLowerCase()] as string;
  });
}

/** The text of every `<t>` element in `xml` (a shared string, an inline string). */
const runs = (xml: string): string =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => xmlText(m[1] as string)).join('');

/** "AB12" → 27 (zero-based column of a cell reference). */
export function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Sheet names of a workbook, in order. */
export function xlsxSheetNames(bytes: Uint8Array): string[] {
  const workbook = text(readZip(bytes), 'xl/workbook.xml') ?? '';
  return [...workbook.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) =>
    xmlText(m[1] as string),
  );
}

/**
 * The rows of the sheet `name` as cell text, empty cells as "". Throws when the workbook has no
 * such sheet.
 */
export function xlsxRows(bytes: Uint8Array, name: string): string[][] {
  const files = readZip(bytes);
  const workbook = text(files, 'xl/workbook.xml') ?? '';
  const sheet = [...workbook.matchAll(/<sheet\b([^>]*)\/?>/g)]
    .map((m) => m[1] as string)
    .find((attrs) => xmlText(/\bname="([^"]*)"/.exec(attrs)?.[1] ?? '') === name);
  if (sheet === undefined) throw new Error(`workbook has no sheet "${name}"`);
  const id = /\br:id="([^"]*)"/.exec(sheet)?.[1];
  const rels = text(files, 'xl/_rels/workbook.xml.rels') ?? '';
  const target = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)]
    .map((m) => m[1] as string)
    .find((attrs) => /\bId="([^"]*)"/.exec(attrs)?.[1] === id);
  const path = /\bTarget="([^"]*)"/.exec(target ?? '')?.[1] ?? '';
  const xml = text(files, path.startsWith('/') ? path.slice(1) : `xl/${path}`);
  if (xml === null) throw new Error(`sheet "${name}" is missing from the workbook`);
  const shared = [
    ...(text(files, 'xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((m) => runs(m[1] as string));
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells: string[] = [];
    for (const cell of (row[1] as string).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1] as string;
      const body = cell[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const at = ref === undefined ? cells.length : columnIndex(ref);
      while (cells.length < at) cells.push('');
      const type = /\bt="([^"]*)"/.exec(attrs)?.[1];
      const value = xmlText(/<v>([^<]*)<\/v>/.exec(body)?.[1] ?? '');
      cells.push(
        type === 's' ? (shared[Number(value)] ?? '') : type === 'inlineStr' ? runs(body) : value,
      );
    }
    return cells;
  });
}
