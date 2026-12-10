import { normalize } from '@bokstavsjakt/game-core';
import {
  licenceLabel,
  needsObligations,
  validateBundleMeta,
  type BundleMeta,
  type LicenceEntry,
} from './licences';
import { RO_DICTIONARIES } from './ro/dictionaries';
import { SV_DICTIONARIES } from './sv/dictionaries';
import { DICTIONARY_TYPES, type ContentLang, type DictionaryType } from './types';

/** The bundle format this code understands (pipeline `BUNDLE_FORMAT`). */
export const DICTIONARY_FORMAT = 1;

export interface DictionaryBundle {
  readonly format: typeof DICTIONARY_FORMAT;
  readonly lang: ContentLang;
  readonly dict: DictionaryType;
  readonly version: string;
  readonly meta: BundleMeta;
  /** Normalised entries, deduplicated and sorted by code point. */
  readonly entries: readonly string[];
}

const RAW: Readonly<Record<ContentLang, Readonly<Partial<Record<DictionaryType, unknown>>>>> = {
  sv: SV_DICTIONARIES,
  ro: RO_DICTIONARIES,
};

/** The dictionary types a language ships, in `DICTIONARY_TYPES` order (BJ-355). */
export function dictionaryTypes(lang: ContentLang): DictionaryType[] {
  return DICTIONARY_TYPES.filter((dict) => RAW[lang][dict] !== undefined);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates parsed bundle JSON against the expected language and type (CNT-3). */
export function parseDictionaryBundle(
  data: unknown,
  lang: ContentLang,
  dict: DictionaryType,
): DictionaryBundle {
  const where = `dictionary ${lang}/${dict}`;
  if (!isRecord(data)) throw new Error(`${where}: expected an object`);
  if (data.format !== DICTIONARY_FORMAT) throw new Error(`${where}: unsupported format`);
  if (data.lang !== lang || data.dict !== dict) throw new Error(`${where}: lang/dict mismatch`);
  if (typeof data.version !== 'string' || !/^[0-9a-f]{12}$/.test(data.version)) {
    throw new Error(`${where}: invalid version`);
  }
  const { entries } = data;
  if (!Array.isArray(entries) || !entries.every((e): e is string => typeof e === 'string')) {
    throw new Error(`${where}: entries must be strings`);
  }
  const meta = validateBundleMeta(data.meta, where);
  if (meta.count !== entries.length) throw new Error(`${where}: meta.count does not match`);
  return { format: DICTIONARY_FORMAT, lang, dict, version: data.version, meta, entries };
}

const bundles = new Map<string, DictionaryBundle>();
const sets = new Map<string, ReadonlySet<string>>();

export function getDictionary(lang: ContentLang, dict: DictionaryType): DictionaryBundle {
  const key = `${lang}/${dict}`;
  let bundle = bundles.get(key);
  if (!bundle) {
    bundle = parseDictionaryBundle(RAW[lang][dict], lang, dict);
    bundles.set(key, bundle);
  }
  return bundle;
}

/**
 * "✓ Känt ord" (CNT-2, BJ-211): true if the normalised answer is in the dictionary. The server
 * runs the same check against `dictionary_entries` loaded from these bundles.
 */
export function isKnownWord(lang: ContentLang, dict: DictionaryType, answer: string): boolean {
  const key = `${lang}/${dict}`;
  let set = sets.get(key);
  if (!set) {
    set = new Set(getDictionary(lang, dict).entries);
    sets.set(key, set);
  }
  const normalized = normalize(answer, lang);
  return normalized !== '' && set.has(normalized);
}

/** Licence entries for every shipped dictionary bundle (feeds docs/LICENSES.md, BJ-121). */
/** The credit an attribution licence asks for, shown on the licence screen (BJ-414). */
const attribution = (meta: BundleMeta): string =>
  `Credit: ${[meta.source, meta.url].filter((x) => x !== null).join(', ')}, licensed ${licenceLabel(meta.licence)}. Changed: entries filtered (length, profanity) and normalised for matching.`;

export function dictionaryLicenceEntries(lang: ContentLang): LicenceEntry[] {
  return dictionaryTypes(lang).map((dict) => {
    const { meta, version } = getDictionary(lang, dict);
    return {
      id: `dict.${lang}.${dict}`,
      kind: 'dictionary',
      title: `Dictionary ${lang}/${dict} (v${version})`,
      ...meta,
      ...(needsObligations(meta.licence) ? { obligations: attribution(meta) } : {}),
      status: 'shipped',
    };
  });
}
