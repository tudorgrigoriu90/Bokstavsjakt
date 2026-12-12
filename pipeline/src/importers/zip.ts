// A minimal ZIP reader (BJ-427) for the files publishers offer as archives (GUS TERYT, GUGiK PRNG)
// and for XLSX workbooks, which are ZIP archives too. Only reads: stored and deflated entries, no
// encryption, no ZIP64. Node's zlib does the inflating, so no dependency is needed.

import { inflateRawSync } from 'node:zlib';

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;

/** Every file of a ZIP archive: entry name (as stored, `/`-separated) → its bytes. */
export function readZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end-of-directory record is the last 22 bytes plus an optional comment of up to 64 KiB.
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === END_OF_DIRECTORY) {
      end = at;
      break;
    }
  }
  if (end === -1) throw new Error('not a ZIP archive');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  const decoder = new TextDecoder('utf-8');
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== DIRECTORY_ENTRY) throw new Error('broken ZIP directory');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue; // a folder
    if (view.getUint32(offset, true) !== LOCAL_HEADER) throw new Error(`broken ZIP entry ${name}`);
    const start =
      offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) files.set(name, data);
    else if (method === 8) files.set(name, new Uint8Array(inflateRawSync(data)));
    else throw new Error(`ZIP entry ${name}: compression method ${method} is not supported`);
  }
  return files;
}

/**
 * The one entry of an archive whose name ends with `suffix` (case ignored), e.g. the CSV inside a
 * TERYT download. Throws when there is none or more than one.
 */
export function zipEntry(files: ReadonlyMap<string, Uint8Array>, suffix: string): Uint8Array {
  const wanted = suffix.toLowerCase();
  const hits = [...files].filter(([name]) => name.toLowerCase().endsWith(wanted));
  if (hits.length !== 1) {
    throw new Error(`expected one ZIP entry ending in "${suffix}", found ${hits.length}`);
  }
  return (hits[0] as [string, Uint8Array])[1];
}
