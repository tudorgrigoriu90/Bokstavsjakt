/** Content languages. A new market is a data addition: a folder `src/<lang>/` (FR-161). */
export type ContentLang = 'sv';

/** A user-visible label in the two UI languages (sv default, en second, FR-160). */
export interface Label {
  readonly sv: string;
  readonly en: string;
}

/**
 * Dictionary types backing the "✓ Känt ord" badge, the daily challenge and solo practice
 * (PRD §10.1). Each has a bundle `dictionaries/<lang>/<type>.json` built by `pipeline/`.
 */
export const DICTIONARY_TYPES = [
  'stad',
  'svensk-ort',
  'land',
  'huvudstad',
  'vatten',
  'landskap',
  'lan',
  'kommun',
  'djur',
  'hundras',
  'fagel',
  'fisk',
  'insekt',
  'vaxt',
  'trad',
  'blomma',
  'svamp',
  'frukt',
  'gronsak',
  'bar',
  'krydda',
  'matratt',
  'bakverk',
  'dryck',
  'fornamn',
  'yrke',
  'sport',
  'klader',
  'farg',
  'instrument',
  'fordon',
  'kroppsdel',
  'sprak',
  'grundamne',
  'svensk-artist',
  'svenskt-lag',
  'religion',
  'svensk-monark',
  'valuta',
  'varldsdel-hav',
  'engelskt-djur',
  'engelsk-farg',
  'engelsk-mat',
  'engelsk-kroppsdel',
  'engelskt-yrke',
  'engelskt-kladesplagg',
] as const;

export type DictionaryType = (typeof DICTIONARY_TYPES)[number];

export function isDictionaryType(value: string): value is DictionaryType {
  return (DICTIONARY_TYPES as readonly string[]).includes(value);
}

/** Deep-freezes plain data so shared content cannot be mutated by a consumer. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
