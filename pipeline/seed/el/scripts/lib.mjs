// Shared cleaning and statistics for the Greek candidate lists.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const ALPHABET = [...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ'];
const GREEK = /^[\p{Script=Greek}\p{M}][\p{Script=Greek}\p{M} '’.-]*$/u;
const HAS_GREEK = /\p{Script=Greek}/u;
const HAS_LATIN = /\p{Script=Latin}/u;
const POLYTONIC = /[\u1f00-\u1fff]/u;
/** Latin capitals and small letters that look like a Greek letter (Latin → Greek). */
export const LOOKALIKE = {
  A: 'Α',
  B: 'Β',
  E: 'Ε',
  H: 'Η',
  I: 'Ι',
  K: 'Κ',
  M: 'Μ',
  N: 'Ν',
  O: 'Ο',
  P: 'Ρ',
  T: 'Τ',
  X: 'Χ',
  Y: 'Υ',
  Z: 'Ζ',
  o: 'ο',
  v: 'ν',
  u: 'υ',
  i: 'ι',
  k: 'κ',
  p: 'ρ',
  a: 'α',
  x: 'χ',
  '\u00b5': 'μ',
};

/** Proposed game fold: lower-case (el), strip tonos/dialytika/polytonic marks, ς → σ. */
export function fold(s) {
  return s
    .normalize('NFC')
    .toLocaleLowerCase('el-GR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ς/g, 'σ')
    .replace(/µ/g, 'μ')
    .normalize('NFC');
}
export const firstLetter = (s) => [...fold(s)][0]?.toLocaleUpperCase('el-GR') ?? '';

/**
 * Cleans raw labels the way pipeline/src/wdlists.ts cleanLabel does, plus the Greek-script rule.
 * Returns the kept labels and how many entries each step removed.
 * opts: maxWords (default 4), keepComma (do not cut at a comma), extraDrop (regex), strip (function)
 */
export function clean(labels, opts = {}) {
  const { maxWords = 4 } = opts;
  const steps = {
    input: labels.length,
    lookalikesRepaired: 0,
    polytonicDropped: 0,
    empty: 0,
    latinScript: 0,
    mixedScript: 0,
    otherScript: 0,
    digits: 0,
    brackets: 0,
    tooManyWords: 0,
    extraRule: 0,
    duplicates: 0,
    disambiguationStripped: 0,
    polytonicKept: 0,
  };
  const seen = new Map();
  for (const raw of labels) {
    let t = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
    const before = t;
    t = t.replace(/\s*\(.*$/, '');
    if (!opts.keepComma) t = t.replace(/,.*$/, '');
    t = t.trim();
    if (opts.strip) t = opts.strip(t);
    if (t !== before) steps.disambiguationStripped++;
    if (opts.repairLookalikes && HAS_GREEK.test(t) && HAS_LATIN.test(t)) {
      // official files sometimes carry a Latin look-alike inside a Greek word ("Aττική" with Latin A)
      const r = [...t].map((ch) => LOOKALIKE[ch] ?? ch).join('');
      if (!HAS_LATIN.test(r)) {
        t = r;
        steps.lookalikesRepaired++;
      }
    }
    if (opts.dropPolytonic && POLYTONIC.test(t)) {
      steps.polytonicDropped++;
      continue;
    }
    if (t === '') {
      steps.empty++;
      continue;
    }
    if (/\d/.test(t)) {
      steps.digits++;
      continue;
    }
    if (/[()[\]{}<>«»"“”]/.test(t)) {
      steps.brackets++;
      continue;
    }
    if (!HAS_GREEK.test(t)) {
      if (HAS_LATIN.test(t)) steps.latinScript++;
      else steps.otherScript++;
      continue;
    }
    if (HAS_LATIN.test(t)) {
      steps.mixedScript++;
      continue;
    }
    if (!GREEK.test(t)) {
      steps.otherScript++;
      continue;
    }
    if (t.split(' ').length > maxWords) {
      steps.tooManyWords++;
      continue;
    }
    if (opts.extraDrop && opts.extraDrop.test(t)) {
      steps.extraRule++;
      continue;
    }
    const key = t.toLocaleLowerCase('el-GR');
    if (seen.has(key)) {
      steps.duplicates++;
      continue;
    }
    if (POLYTONIC.test(t)) steps.polytonicKept++;
    seen.set(key, t);
  }
  const out = [...seen.values()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  steps.output = out.length;
  steps.distinctFolded = new Set(out.map(fold)).size;
  return { out, steps };
}

/** Deterministic sample (mulberry32, fixed seed) so the dossier can be reproduced. */
export function sample(list, n = 15, seed = 20261211) {
  let a = seed >>> 0;
  const rnd = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...list];
  const out = [];
  while (out.length < n && pool.length > 0)
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

export function perLetter(list) {
  const c = Object.fromEntries(ALPHABET.map((l) => [l, 0]));
  let other = 0;
  for (const e of list) {
    const l = firstLetter(e);
    if (l in c) c[l]++;
    else other++;
  }
  return { ...c, other };
}

export function readBindings(root, name) {
  const p = join(root, 'raw', 'wikidata', `${name}.json`);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, 'utf8')).results.bindings.map((b) =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])),
  );
}

export function writeList(root, name, header, list) {
  writeFileSync(
    join(root, 'lists', `${name}.txt`),
    [...header.map((h) => `# ${h}`), ...list].join('\n') + '\n',
  );
}
